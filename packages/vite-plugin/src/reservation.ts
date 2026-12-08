import { existsSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

import {
  buildCanonicalMap,
  computeFileReach,
  computeReachableFiles,
  createModuleResolver,
  createSharedSlotReservation,
  type DevupCompiler,
  planAtomHoist,
  reservationGraph,
  SOURCE_FILE_REGEX,
  viteImportConditions,
  type WasmImportAliases,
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
export function recordReads<Module extends { readonly path: string }>(
  resolver: (specifier: string, importer: string) => Module | undefined,
  read: Set<string>,
): (specifier: string, importer: string) => Module | undefined {
  return (specifier, importer) => {
    const module = resolver(specifier, importer)
    if (module) read.add(readKey(module.path))
    return module
  }
}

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
  },
) {
  const slots = createSharedSlotReservation(compiler)
  const reading = options.reading ?? ((scan) => scan())
  const reserveSlots = (...args: Parameters<typeof slots.reserve>) =>
    reading(() => slots.reserve(...args))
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
  /**
   * Every file the settled reservation read: the sources it found, the
   * modules its extraction resolved to and the files it watches. Changing
   * what another file holds cannot change it; creating or deleting one can.
   */
  let read: ReadonlySet<string> | undefined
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
  function invalidate(file?: string, timestamp?: number, event?: FileEvent) {
    if (file) {
      const path = resolve(file.split('?')[0] ?? file)
      const generated = relative(resolve(options.distDir), path)
      const css = relative(resolve(options.cssDir), path)
      if (
        ['compat.d.ts', 'theme.d.ts', '.gitignore'].includes(generated) ||
        /^devup-ui(?:-\d+)?\.css$/.test(css)
      )
        return
      if (
        !SOURCE_FILE_REGEX.test(path.toLowerCase()) &&
        !explicitInputs.has(path) &&
        !dependencies.some((dependency) => resolve(dependency) === path) &&
        !options.relevant?.(path)
      )
        return
      if (event === 'update' && unread(path)) return
      if (timestamp !== undefined) {
        if (notifications.get(path) === timestamp) return
        notifications.set(path, timestamp)
      }
    }
    revision++
    slots.invalidate()
  }
  async function prepare() {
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
      compiler.setModuleResolver(
        recordReads(
          createModuleResolver({
            cwd: cwd ?? process.cwd(),
            toId: (path) => path.replaceAll('\\', '/'),
            conditions,
          }),
          reads,
        ),
      )
      reserveSlots(
        {
          roots: [...roots],
          entries,
          include: options.include,
          cwd: cwd ?? process.cwd(),
          package: options.package,
          importAliases: options.importAliases,
          toId: (path) => path.replaceAll('\\', '/'),
          conditions,
        },
        {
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
        },
      )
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
    /** The markers the last scan's styles select; `undefined` before one ran */
    get markerSelections() {
      return slots.markerSelections
    },
    /** The ids the last scan extracted */
    get reservedIds() {
      return slots.reservedIds
    },
    reserve(): Promise<void> {
      if (!environments.size || prepared === revision) return Promise.resolve()
      if (!pending)
        pending = prepare().finally(() => {
          pending = undefined
        })
      return pending
    },
  }
}
