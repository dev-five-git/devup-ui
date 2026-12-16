import { resolve } from 'node:path'

import {
  reservationGraph,
  type ReservationInventory,
} from '@devup-ui/plugin-utils'

/** What a dev server served of a module the last time it extracted it */
export interface ServedModule {
  /** The module's file */
  readonly file: string
  /** The code the transform extracted */
  readonly input: string
  /** Whether `input` was the file's code on disk, as the reservation read it */
  readonly read: boolean
  /** The code the extraction gave back */
  readonly output: string
  /**
   * Whether the extraction left the code as it was and took no style from
   * it: whether or not it runs leaves the sheets as they are
   */
  readonly inert: boolean
  /**
   * The version of `output` the page reports evaluating, for a module the
   * client environment served with a report
   */
  readonly version?: number
}

/**
 * The modules a dev server extracts again after the engine started again as
 * a fresh start does, so that it holds the styles of every module the page
 * holds: the ones its entries import, then the ones they load lazily, each in
 * path order. A module comes back with its previous output, which the page
 * runs; if any extracts to something else, the page must load again.
 *
 * `undefined` when the page may hold a module whose extraction nothing tells:
 * one no entry reaches any more (a file imported only through a path the
 * discovery does not see, say), or one whose code was not the file's on disk
 * when it was served, which a plugin before this one may have changed. A
 * module whose file changed since it was served is left out: the dev server
 * updates it on its own, and it extracts when the page loads it again. So is
 * a deleted one, and an inert one no entry reaches.
 */
export function planStructureUpdate(
  served: Iterable<readonly [id: string, module: ServedModule]>,
  inventory: ReservationInventory,
  exists: (path: string) => boolean,
): [id: string, module: ServedModule][] | undefined {
  const entries = inventory.resolutions.entries.map((entry) => resolve(entry))
  if (!entries.length) return
  const graph = reservationGraph(inventory)
  const reach = (lazy: boolean) => {
    const reached = new Set<string>()
    const queue = entries.filter((entry) => graph.fileSet.has(entry))
    for (const file of queue) {
      if (reached.has(file)) continue
      reached.add(file)
      queue.push(...graph.staticImports.get(file)!)
      if (lazy) queue.push(...graph.dynamicImports.get(file)!)
    }
    return reached
  }
  const imported = reach(false)
  const loaded = reach(true)
  const eager: [string, ServedModule][] = []
  const lazy: [string, ServedModule][] = []
  for (const [id, module] of served) {
    const path = resolve(module.file)
    const key = path.replaceAll('\\', '/')
    const code = inventory.sources.get(key)
    if (code === undefined && !exists(path)) continue
    if (!loaded.has(path)) {
      if (module.inert) continue
      return
    }
    if (!module.read) return
    if (module.input !== code) continue
    ;(imported.has(path) ? eager : lazy).push([id, module])
  }
  const order = (
    [left]: readonly [string, ServedModule],
    [right]: readonly [string, ServedModule],
  ) => (left < right ? -1 : left > right ? 1 : 0)
  return [...eager.sort(order), ...lazy.sort(order)]
}
