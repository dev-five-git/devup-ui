import type { ResolvedModule } from './import-graph'
import type { CommittedRows } from './shared-slots'

/** What a module resolver gives for one import */
type Resolved = Readonly<ResolvedModule> | null | undefined

/** What a module resolver gave for one import: a module, none, or `false` for an error */
type Resolution = Resolved | false

/** The imports a module resolver resolved, by specifier and importer */
export type ResolutionLog = Map<
  string,
  readonly [specifier: string, importer: string, resolution: Resolution]
>

type ModuleResolver = (specifier: string, importer: string) => Resolved

declare global {
  var __devupUiEngineEpochs: WeakMap<object, number> | undefined
}

function epochs(): WeakMap<object, number> {
  return (globalThis.__devupUiEngineEpochs ??= new WeakMap())
}

/**
 * How many times something that can take class or file slots out of `engine`,
 * or change how a source extracts, ran on it: a reset, a state import, a
 * removed file, the options or the theme. Every compiler of a process (Next's
 * server and client) shares the engine, so the count lives on `globalThis`.
 */
export function engineEpoch(engine: object): number {
  return epochs().get(engine) ?? 0
}

/** Count one more change of `engine` that `engineEpoch` tells */
export function touchEngine(engine: object): void {
  epochs().set(engine, engineEpoch(engine) + 1)
}

/** `resolver`, logging what it gives for each import into `log` */
export function recordResolutions(
  resolver: ModuleResolver,
  log: ResolutionLog,
): ModuleResolver {
  return (specifier, importer) => {
    const key = JSON.stringify([specifier, importer])
    try {
      const resolution = resolver(specifier, importer)
      log.set(key, [specifier, importer, resolution])
      return resolution
    } catch (error) {
      log.set(key, [specifier, importer, false])
      throw error
    }
  }
}

function resolveAgain(
  resolver: ModuleResolver,
  specifier: string,
  importer: string,
): Resolution {
  try {
    return resolver(specifier, importer)
  } catch {
    return false
  }
}

/** A module, `null` for none, or `false` for an error */
function settle(resolution: Resolution) {
  return resolution === false ? false : (resolution ?? null)
}

/**
 * The modules whose source changed since `log` was taken, or `undefined`
 * once an import resolves to another module, to none or to an error where
 * it did not then. `fresh` receives what each import resolves to now.
 */
export function changedModules(
  log: ResolutionLog,
  resolver: ModuleResolver,
  fresh: ResolutionLog,
): Set<string> | undefined {
  const changed = new Set<string>()
  for (const [key, [specifier, importer, previous]] of log) {
    const current = resolveAgain(resolver, specifier, importer)
    fresh.set(key, [specifier, importer, current])
    const now = settle(current)
    const then = settle(previous)
    if (!now || !then) {
      if (now !== then) return undefined
    } else if (now.path !== then.path) return undefined
    else if (now.code !== then.code) changed.add(now.path)
  }
  return changed
}

function sameList(
  current: readonly string[],
  previous: readonly string[],
): boolean {
  return (
    current.length === previous.length &&
    current.every((value, index) => previous[index] === value)
  )
}

function sameImports(
  current: CommittedRows['inventory']['resolutions']['imports'],
  previous: CommittedRows['inventory']['resolutions']['imports'],
): boolean {
  return (
    current.size === previous.size &&
    [...current].every(([importer, targets]) => {
      const prior = previous.get(importer)
      return (
        prior !== undefined &&
        targets.size === prior.size &&
        [...targets].every(
          ([specifier, target]) => prior.get(specifier) === target,
        )
      )
    })
  )
}

/**
 * Whether `current` reads the same files and the same rows, with the same
 * directories, the same imports resolving to the same files, as `previous`:
 * only sources may differ.
 */
export function sameShape(
  current: CommittedRows,
  previous: CommittedRows,
): boolean {
  const now = current.inventory
  const then = previous.inventory
  return (
    current.rows.length === previous.rows.length &&
    current.rows.every(
      ([filename, , cssDir], index) =>
        previous.rows[index]?.[0] === filename &&
        previous.rows[index][2] === cssDir,
    ) &&
    sameList(now.dependencies, then.dependencies) &&
    sameList(now.packageManifests, then.packageManifests) &&
    sameList(now.resolutions.entries, then.resolutions.entries) &&
    sameImports(now.resolutions.imports, then.resolutions.imports) &&
    now.sources.size === then.sources.size &&
    [...now.sources.keys()].every((path) => then.sources.has(path))
  )
}

/**
 * The rows of `current` that read a changed file: their own source changed,
 * or they import one, directly or through other modules, by the imports the
 * reservation resolved (`log`) or the discovery found. `toId` names a
 * discovered file as the rows and the log do.
 */
export function rowsReading(
  current: CommittedRows,
  previous: CommittedRows,
  changed: ReadonlySet<string>,
  log: ResolutionLog,
  toId: (physicalPath: string) => string,
): Set<string> {
  const reached = new Set(changed)
  current.rows.forEach(([filename, code], index) => {
    if (previous.rows[index]?.[1] !== code) reached.add(filename)
  })
  for (const [path, code] of current.inventory.sources)
    if (previous.inventory.sources.get(path) !== code) reached.add(toId(path))
  const importers = new Map<string, Set<string>>()
  const link = (importer: string, target: string) => {
    let set = importers.get(target)
    if (!set) importers.set(target, (set = new Set()))
    set.add(importer)
  }
  for (const [, importer, resolution] of log.values())
    if (resolution) link(importer, resolution.path)
  for (const [importer, targets] of current.inventory.resolutions.imports)
    for (const target of targets.values()) link(toId(importer), toId(target))
  const pending = [...reached]
  for (const target of pending)
    for (const importer of importers.get(target) ?? [])
      if (!reached.has(importer)) {
        reached.add(importer)
        pending.push(importer)
      }
  return new Set(
    current.rows
      .map(([filename]) => filename)
      .filter((filename) => reached.has(filename)),
  )
}
