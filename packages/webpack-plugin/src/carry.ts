import {
  getBuildOwnership,
  type ReservationInput,
  type ResolvedModule,
} from '@devup-ui/plugin-utils'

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

/**
 * What a one-shot build that prepared alone left in the engine. The next
 * one-shot build of the process (Next's client compiler after its server
 * compiler) takes the engine over as it stands instead of resetting it and
 * preparing it again, when it would prepare it the same.
 */
export interface EngineCarry {
  /** The options and the theme the engine was set up with */
  readonly settings: string
  /** The files the discovery read */
  readonly inputs: readonly ReservationInput[]
  /** The canonical map and the atom hoist plan made of them */
  readonly plan: string
  /** What the imports the preparation extracted through resolved to */
  readonly resolutions: ResolutionLog
  readonly selections: readonly string[] | undefined
  readonly reservedIds: readonly string[]
  /** The build generation the engine was left at; unset while its build runs */
  generation?: number
  /** Whether an extraction past the preparation changed the engine */
  spoiled?: boolean
}

declare global {
  var __devupUiCarry: WeakMap<object, EngineCarry> | undefined
}

function carries(): WeakMap<object, EngineCarry> {
  return (globalThis.__devupUiCarry ??= new WeakMap())
}

/** Keep `carry` as what the build running on `engine` leaves in it */
export function keepCarry(engine: object, carry: EngineCarry): void {
  carries().set(engine, carry)
}

export function dropCarry(engine: object): void {
  carries().delete(engine)
}

/**
 * What the build that ended last left in `engine`, when no build runs and none
 * began or ended since. The plugin and its loaders load as separate modules,
 * so the record lives on `globalThis`.
 */
export function takeableCarry(engine: object): EngineCarry | undefined {
  const carry = carries().get(engine)
  const { running, generation } = getBuildOwnership()
  return running === 0 && carry?.generation === generation ? carry : undefined
}

/** Tell the build running on `engine` that an extraction changed the engine */
export function spoilCarry(engine: object): void {
  const carry = carries().get(engine)
  if (carry) carry.spoiled = true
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

function sameResolution(current: Resolution, previous: Resolution): boolean {
  if (!current || !previous) return current === previous
  return current.path === previous.path && current.code === previous.code
}

/** Whether `resolver` resolves every import of `log` as it was logged */
export function resolvesAlike(
  resolver: ModuleResolver,
  log: ResolutionLog,
): boolean {
  return [...log.values()].every(([specifier, importer, previous]) =>
    sameResolution(resolveAgain(resolver, specifier, importer), previous),
  )
}

/** Whether the discovery read the same files as the carried one */
export function sameInputs(
  current: readonly ReservationInput[],
  previous: readonly ReservationInput[],
): boolean {
  return (
    current.length === previous.length &&
    current.every(
      ({ physicalPath, filename, code }, index) =>
        previous[index]?.physicalPath === physicalPath &&
        previous[index].filename === filename &&
        previous[index].code === code,
    )
  )
}
