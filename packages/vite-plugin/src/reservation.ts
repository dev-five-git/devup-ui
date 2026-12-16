import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

import {
  buildCanonicalMap,
  changedModules,
  collectReservationInputs,
  type CommittedRows,
  computeFileReach,
  computeReachableFiles,
  createKeptSources,
  createModuleResolver,
  createSharedSlotReservation,
  createStructureTracker,
  type DevupCompiler,
  engineEpoch,
  extractedNeedles,
  planAtomHoist,
  recordResolutions,
  reservationGraph,
  type ReservationInventory,
  type ResolutionLog,
  rowsReading,
  sameShape,
  SOURCE_FILE_REGEX,
  viteImportConditions,
  type WasmImportAliases,
  withSourceCache,
} from '@devup-ui/plugin-utils'

import type { HtmlReservationEntry } from './html-reservation'
import { packageBoundary } from './package-boundary'
import {
  environmentInputs,
  physicalEnvironmentEntries,
  type ReservationConfig,
  type ReservationEnvironment,
} from './reservation-inputs'

/** What a file event did, as Vite's `hotUpdate` and `watchChange` name it */
export type FileEvent = 'create' | 'update' | 'delete'

/**
 * How the read files are told apart: by absolute path, in one case, so a
 * file an import names in another case on a case-insensitive file system is
 * never taken for a file nothing read
 */
export function readKey(path: string): string {
  return resolve(path).toLowerCase()
}

/**
 * `resolver`, adding the key of every module it resolves to
 * `read`: the files an extraction through it reads besides its own.
 */
export function recordReads<
  Module extends { readonly path: string } | null | undefined,
>(
  resolver: (specifier: string, importer: string) => Module,
  read: Set<string>,
): (specifier: string, importer: string) => Module {
  return (specifier, importer) => {
    const module = resolver(specifier, importer)
    if (module) read.add(readKey(module.path))
    return module
  }
}

/** How many times, and how long each, a reservation waits for a write */
const WRITE_WAITS = 10
const WRITE_WAIT_MS = 10

export function createViteReservation(
  compiler: DevupCompiler,
  options: {
    readonly package: string
    readonly include: readonly string[]
    readonly importAliases: WasmImportAliases
    readonly singleCss: boolean
    readonly atomHoist?: number
    readonly cssDir: string
    readonly distDir: string
    readonly relevant?: (file: string) => boolean
    /** Runs a scan; a one-shot build reads its sources through one cache */
    readonly reading?: <T>(scan: () => T) => T
    /**
     * The dev server only: once the files the reservation finds, what they
     * import or the packages they name change, reset the engine and set it
     * up as a fresh start does (its settings, theme and file numbers). The
     * reservation then installs the plan and reserves every file, as the
     * first one does. Returns what to run once the reservation settles,
     * before any transform waiting for it goes on, with what it found; or
     * nothing when it left the engine as it is, as it does an engine another
     * build shares.
     */
    readonly restructure?: () =>
      ((inventory: ReservationInventory) => Promise<void>) | undefined
  },
) {
  const slots = createSharedSlotReservation(compiler)
  const reading = options.reading ?? ((scan) => scan())
  const structure = createStructureTracker(() =>
    extractedNeedles(options.package, options.importAliases),
  )
  const kept = createKeptSources()
  const environments = new Map<
    string,
    { config: ReservationConfig; environment: ReservationEnvironment }
  >()
  const notifications = new Map<string, number>()
  let revision = 0
  let prepared = -1
  let pending: Promise<void> | undefined
  let dependencies: readonly string[] = []
  const explicitInputs = new Set<string>()
  let watch: ((paths: readonly string[]) => void) | undefined
  let installed = false
  /** What the imports the reservations extracted through resolved to */
  let log: ResolutionLog = new Map()
  /** The engine's epoch (`engineEpoch`) at the last reservation */
  let reservedAt: number | undefined
  /**
   * Every file the settled reservation read: the sources it found, the
   * modules its extraction resolved to and the files it watches. Changing
   * what another file holds cannot change it; creating or deleting one can.
   */
  let read: ReadonlySet<string> | undefined
  /** What the last reservation found */
  let found: ReservationInventory | undefined
  /** What runs once the reservation that started the engine again settles */
  let restarted:
    ((inventory: ReservationInventory) => Promise<void>) | undefined
  /** What a restart runs once the reservation settles, while it runs */
  let settling: Promise<void> | undefined
  /** Whether a change of `path`'s contents leaves the reservation as it is */
  function unread(path: string): boolean {
    return (
      read !== undefined &&
      prepared === revision &&
      !read.has(readKey(path)) &&
      !explicitInputs.has(path) &&
      !options.relevant?.(path)
    )
  }
  /**
   * Whether `path` holds the code the settled reservation found in it, so a
   * reservation run again would read the same and change nothing. The dev
   * server reports each change twice, from its watcher and from its update
   * hook, and the reservation the first report starts has usually read the
   * file by the time the second one arrives.
   */
  function unchanged(path: string): boolean {
    const code =
      prepared === revision
        ? found?.sources.get(path.replaceAll('\\', '/'))
        : undefined
    if (code === undefined) return false
    try {
      return readFileSync(path, 'utf-8') === code
    } catch {
      return false
    }
  }
  function invalidate(file?: string, timestamp?: number, event?: FileEvent) {
    let source = false
    if (file) {
      const path = resolve(file.split('?')[0] ?? file)
      // The stamp tells a changed file; one the watcher reports is read
      // again all the same
      kept.forget(path)
      const generated = relative(resolve(options.distDir), path)
      const css = relative(resolve(options.cssDir), path)
      if (
        ['compat.d.ts', 'theme.d.ts', '.gitignore'].includes(generated) ||
        /^devup-ui(?:-\d+)?\.css$/.test(css)
      )
        return
      source = SOURCE_FILE_REGEX.test(path.toLowerCase())
      if (
        !source &&
        !explicitInputs.has(path) &&
        !dependencies.some((dependency) => resolve(dependency) === path) &&
        !options.relevant?.(path)
      )
        return
      if (event === 'update' && (unread(path) || unchanged(path))) return
      if (timestamp !== undefined) {
        if (notifications.get(path) === timestamp) return
        notifications.set(path, timestamp)
      }
    } else kept.forget()
    revision++
    // A changed source leaves the next reservation to extract again only the
    // files that read a changed source. Anything else (a configuration, an
    // HTML entry, a manifest) reserves every file.
    if (!source) slots.invalidate()
  }
  /**
   * Whether a source the last reservation found code in reads empty in
   * `inventory`, as one does between being truncated and written
   */
  function emptied(inventory: ReservationInventory) {
    for (const [key, code] of inventory.sources)
      if (!code && found?.sources.get(key)) return true
    return false
  }
  async function prepare() {
    let waits = 0
    while (prepared !== revision) {
      const current = revision
      const entries: HtmlReservationEntry[] = []
      const watched = new Set<string>()
      const roots = new Set<string>()
      let cwd: string | undefined
      let conditions: readonly string[] | undefined
      for (const { config, environment } of environments.values()) {
        const root = config.root ?? process.cwd()
        cwd ??= root
        conditions ??= viteImportConditions(config)
        for (const name of ['src', 'app']) {
          const path = resolve(root, name)
          watched.add(path)
          if (existsSync(path)) roots.add(path)
        }
        const physical = await physicalEnvironmentEntries(config, environment)
        entries.push(...physical.entries)
        for (const path of [
          ...physical.html,
          ...(config.configFileDependencies ?? []),
          resolve(root, 'tsconfig.json'),
          resolve(root, 'package.json'),
          resolve(root, 'bun.lock'),
        ])
          watched.add(path)
      }
      // An event during the parser await supersedes this entire candidate batch.
      if (current !== revision) continue
      // What an earlier reservation read stays: a resolver may remember modules
      const reads = new Set<string>(read)
      const toId = (path: string) => path.replaceAll('\\', '/')
      const resolver = createModuleResolver({
        cwd: cwd ?? process.cwd(),
        toId,
        conditions,
        // The modules it resolves to are read like the discovery's
        readCode: kept.read,
      })
      const discovery = {
        roots: [...roots],
        entries,
        include: options.include,
        cwd: cwd ?? process.cwd(),
        package: options.package,
        importAliases: options.importAliases,
        toId,
        conditions,
        readSource: kept.read,
        importedSpecifiers: kept.importedSpecifiers,
      }
      // A reservation reads each source once: the discovery reads every file
      // and the extraction then resolves imports into the same files. Without
      // the build's cache (the dev server, a watch build) each reservation
      // starts from a fresh one, and the discovery reads through `kept`: a
      // file whose stamp is unchanged since an earlier reservation read it is
      // not read or parsed again.
      const cache = new Map()
      const scan = <T>(work: () => T) =>
        reading(() => withSourceCache(work, cache))
      const inventory = scan(() => collectReservationInputs(discovery))
      // A file read while it is written (truncated, then written) reads
      // empty: an empty source imports and extracts nothing, so planning from
      // it would start the engine again and reload the page. Wait for the
      // write to finish, as Vite does when it reads a changed file.
      if (waits < WRITE_WAITS && emptied(inventory)) {
        waits++
        await new Promise((done) => setTimeout(done, WRITE_WAIT_MS))
        continue
      }
      // What a fresh start plans from changed: start again from what it
      // starts from, before the module resolver below (a reset drops it)
      const settle = structure.changed(inventory)
        ? options.restructure?.()
        : undefined
      if (settle) {
        restarted = settle
        installed = false
        log = new Map()
        slots.invalidate()
      }
      const batch: ResolutionLog = new Map()
      compiler.setModuleResolver(
        recordReads(recordResolutions(resolver, batch), reads),
      )
      const now = engineEpoch(compiler)
      // A reservation that throws leaves the next one to reserve every file
      const previousAt = reservedAt
      reservedAt = undefined
      let fresh: ResolutionLog | undefined
      // A file that reads no changed source extracts as it did at the last
      // reservation, so it hands out no new slot: only the files that read
      // one extract again, while nothing else changed the engine and the
      // discovery found the same files and imports
      const affected = (committed: CommittedRows, current: CommittedRows) => {
        if (previousAt !== now || !sameShape(current, committed)) return
        const answers: ResolutionLog = new Map()
        const modules = changedModules(log, resolver, answers)
        if (!modules) return
        fresh = answers
        return rowsReading(current, committed, modules, log, toId)
      }
      scan(() =>
        slots.reserve(discovery, {
          inventory,
          beforeReserve(inventory) {
            if (installed) return
            const threshold = options.atomHoist ?? 2
            if (
              !options.singleCss &&
              Number.isFinite(threshold) &&
              threshold > 0
            ) {
              const graph = reservationGraph(inventory)
              const root = cwd ?? process.cwd()
              const graphOptions = {
                graph,
                cwd: root,
                srcDir: root,
                keyBy: 'absolute' as const,
              }
              const canonical = buildCanonicalMap(graphOptions)
              const entries = inventory.resolutions.entries.map((entry) =>
                resolve(entry),
              )
              if (entries.length) {
                const reachable = computeReachableFiles({
                  graph,
                  srcDir: root,
                  entries,
                })
                entries.push(
                  ...reachable.filter((file) => graph.dynamicTargets.has(file)),
                )
              }
              const reach = computeFileReach({ ...graphOptions, entries })
              const plan = planAtomHoist(canonical, reach, threshold)
              compiler.importCanonicalMap(canonical)
              if (plan) {
                compiler.importFileRoutes(plan.reachByBucket)
                compiler.setAtomHoist(plan.threshold)
              }
            }
            // Scratch may freeze even when the engine later throws. Never reinstall.
            installed = true
          },
          singleCss: options.singleCss,
          importMainCssInCode: true,
          importMainCssInCss: false,
          cssDir: ({ filename }) => {
            const directory = relative(
              dirname(filename),
              options.cssDir,
            ).replaceAll('\\', '/')
            return directory.startsWith('./') ? directory : `./${directory}`
          },
          affected,
        }),
      )
      // What this reservation did not read is gone or no longer reached
      kept.sweep()
      // The rows extracted again resolved their imports anew
      log = fresh ? new Map([...fresh, ...batch]) : batch
      reservedAt = now
      for (const path of slots.packageManifests) watched.add(path)
      const isBoundary = packageBoundary()
      for (const path of slots.dependencies) {
        watched.add(path)
        watched.add(dirname(path))
        let directory = dirname(path)
        while (directory !== dirname(directory)) {
          watched.add(resolve(directory, 'package.json'))
          if (isBoundary(directory)) break
          directory = dirname(directory)
        }
      }
      dependencies = [...watched]
      watch?.(dependencies)
      for (const path of dependencies) reads.add(readKey(path))
      read = reads
      prepared = current
      found = inventory
      if (restarted && prepared === revision) {
        const settled = restarted
        restarted = undefined
        settling = settled(inventory).finally(() => {
          settling = undefined
        })
        await settling
      }
    }
  }
  return {
    configure(config: ReservationConfig | undefined) {
      if (!config) return
      const values = Object.entries(config.environments ?? {})
      for (const [name, environment] of values.length
        ? values
        : [['default', config] as const]) {
        environments.set(`${config.root ?? process.cwd()}:${name}`, {
          config,
          environment,
        })
      }
      explicitInputs.clear()
      for (const { config, environment } of environments.values()) {
        const root = config.root ?? process.cwd()
        for (const file of [
          ...environmentInputs(environment),
          ...(config.configFileDependencies ?? []),
          'tsconfig.json',
          'package.json',
          'bun.lock',
        ])
          explicitInputs.add(resolve(root, file))
      }
      invalidate()
    },
    invalidate,
    get revision() {
      return revision
    },
    get prepared() {
      return prepared
    },
    watch(callback: (paths: readonly string[]) => void) {
      watch = callback
      watch(dependencies)
    },
    get dependencies() {
      return dependencies
    },
    /**
     * The code of `file` on disk as the last reservation read it, if it
     * read it
     */
    source(file: string): string | undefined {
      return found?.sources.get(resolve(file).replaceAll('\\', '/'))
    },
    /** The markers the last scan's styles select; `undefined` before one ran */
    get markerSelections() {
      return slots.markerSelections
    },
    /** The ids the last scan extracted */
    get reservedIds() {
      return slots.reservedIds
    },
    reserve(): Promise<void> {
      // What a restart runs once the reservation settles finishes first
      if (settling) return settling
      if (!environments.size || prepared === revision) return Promise.resolve()
      if (!pending)
        pending = prepare().finally(() => {
          pending = undefined
        })
      return pending
    },
  }
}
