import { parseImports } from './import-graph'
import type {
  ReservationInventory,
  ReservationResolutions,
} from './reservation-discovery'

/**
 * Tells whether a dev server's or a watch build's reservation discovery
 * differs from the one before in anything a fresh start plans from: the
 * files it finds, what each imports and resolves its imports to, the files
 * it reserves the slots of, and which files name a package the file
 * numbering and the reservation look for (`needles`). A plain content edit
 * differs in none of them: it costs a string compare per file, and one import
 * parse per file whose code changed.
 */
export interface StructureTracker {
  /**
   * Whether `inventory` differs in its structure from the one `changed` saw
   * last. The first one it sees differs from none. It is the one compared with
   * from then on, whatever it returns.
   */
  changed(inventory: ReservationInventory): boolean
}

/** What a fresh start reads of a file's code: what it imports, and the needles it names */
export function structureSignature(
  filename: string,
  code: string,
  needles: readonly string[],
): string {
  return JSON.stringify([
    parseImports(filename, code)
      .map(({ kind, specifier }) => `${kind}:${specifier}`)
      .sort(),
    needles.map((needle) => code.includes(needle)),
  ])
}

function sameResolutions(
  current: ReservationResolutions,
  previous: ReservationResolutions,
): boolean {
  if (
    current.entries.length !== previous.entries.length ||
    current.entries.some((entry, index) => previous.entries[index] !== entry) ||
    current.imports.size !== previous.imports.size
  )
    return false
  for (const [importer, targets] of current.imports) {
    const prior = previous.imports.get(importer)
    if (!prior || prior.size !== targets.size) return false
    for (const [specifier, target] of targets)
      if (prior.get(specifier) !== target) return false
  }
  return true
}

export function createStructureTracker(
  needles: () => readonly string[],
): StructureTracker {
  let last: ReservationInventory | undefined
  /** The signature of the code each file had when it was last compared */
  const signatures = new Map<string, readonly [code: string, value: string]>()
  const signature = (path: string, code: string) => {
    const known = signatures.get(path)
    if (known?.[0] === code) return known[1]
    const value = structureSignature(path, code, needles())
    signatures.set(path, [code, value])
    return value
  }
  const differs = (
    current: ReservationInventory,
    previous: ReservationInventory,
  ): boolean => {
    if (
      current.sources.size !== previous.sources.size ||
      current.inputs.length !== previous.inputs.length ||
      current.inputs.some(
        ({ filename }, index) => previous.inputs[index]?.filename !== filename,
      ) ||
      !sameResolutions(current.resolutions, previous.resolutions)
    )
      return true
    for (const [path, code] of current.sources) {
      const prior = previous.sources.get(path)
      if (prior === undefined) return true
      if (prior !== code && signature(path, prior) !== signature(path, code))
        return true
    }
    return false
  }
  return {
    changed(inventory) {
      const previous = last
      last = inventory
      if (!previous) return false
      const result = differs(inventory, previous)
      // Only the files of the inventory are compared again
      for (const path of signatures.keys())
        if (!inventory.sources.has(path)) signatures.delete(path)
      return result
    },
  }
}

/**
 * The files whose extraction a new canonical map changes: those that collapse
 * into another bucket than before, and the bucket roots that gain their first
 * member or lose their last.
 */
export function movedFiles(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): Set<string> {
  const moved = new Set<string>()
  for (const file of new Set([...Object.keys(before), ...Object.keys(after)]))
    if (before[file] !== after[file]) moved.add(file)
  const roots = (map: Readonly<Record<string, string>>) =>
    new Set(Object.values(map).filter((bucket) => bucket !== '@global'))
  const was = roots(before)
  const is = roots(after)
  for (const bucket of new Set([...was, ...is]))
    if (was.has(bucket) !== is.has(bucket)) moved.add(bucket)
  return moved
}
