import { dirname, relative, resolve } from 'node:path'

import {
  changedModules,
  type CommittedRows,
  createModuleResolver,
  createSharedSlotReservation,
  type DevupCompiler,
  esmImportConditions,
  recordResolutions,
  type ReservationInventory,
  type ResolutionLog,
  rowsReading,
  sameShape,
  type WasmImportAliases,
} from '@devup-ui/plugin-utils'
import type { Compiler } from 'webpack'

import type { DevupUIWebpackPluginOptions } from './plugin'

type ReservedOptions = Pick<Compiler['options'], 'context' | 'entry'> &
  Partial<Pick<Compiler['options'], 'resolve'>>

export function createWebpackReservation(
  options: Omit<DevupUIWebpackPluginOptions, 'importAliases'>,
  importAliases: WasmImportAliases,
  compiler: Pick<DevupCompiler, 'reserveClassSlots' | 'setModuleResolver'>,
  /** What changed the engine besides reservations, counted (`engineEpoch`) */
  epoch: () => number = () => 0,
) {
  const slots = createSharedSlotReservation(compiler)
  /** What the imports the reservations extracted through resolved to */
  let log: ResolutionLog = new Map()
  /** The engine's epoch at the last reservation */
  let reservedAt: number | undefined
  return Object.assign(reserve, { slots, changed })
  /**
   * Reserve the slots of the files webpack's options reach, handing their
   * inventory to `beforeReserve` first whenever it changed. `inventory`, when
   * given, is a discovery made with the same options just before. The
   * discovery reads each file with `readSource`, when given.
   */
  function reserve(
    compilerOptions: ReservedOptions,
    beforeReserve?: (inventory: ReservationInventory) => void,
    inventory?: ReservationInventory,
    readSource?: (path: string) => string,
  ) {
    slots.invalidate()
    run(compilerOptions, false, beforeReserve, inventory, readSource)
  }
  /**
   * Reserve what reserving every file webpack's options reach would, by
   * extracting again only the files that read a source changed since the
   * last reservation: every other file extracts as it did then, so it hands
   * out no new slot. Anything else changing reserves every file. The
   * discovery reads each file with `readSource`, when given; `inventory`,
   * when given, is a discovery made with the same options just before.
   */
  function changed(
    compilerOptions: ReservedOptions,
    readSource?: (path: string) => string,
    inventory?: ReservationInventory,
  ) {
    run(compilerOptions, true, undefined, inventory, readSource)
  }
  function run(
    { context, entry, resolve: resolveOptions }: ReservedOptions,
    incremental: boolean,
    beforeReserve?: (inventory: ReservationInventory) => void,
    inventory?: ReservationInventory,
    readSource?: (path: string) => string,
  ) {
    const cwd = process.cwd()
    const root = resolve(context ?? cwd)
    // The loaders extract files under ids relative to the project root
    const toId = (path: string) => relative(root, path).replaceAll('\\', '/')
    const conditions = esmImportConditions(resolveOptions)
    const resolver = createModuleResolver({ cwd: root, toId, conditions })
    const batch: ResolutionLog = new Map()
    compiler.setModuleResolver(recordResolutions(resolver, batch))
    const now = epoch()
    // A reservation that throws leaves the next one to reserve every file
    const previousAt = reservedAt
    reservedAt = undefined
    let fresh: ResolutionLog | undefined
    const affected = (committed: CommittedRows, current: CommittedRows) => {
      if (previousAt !== now || !sameShape(current, committed)) return
      const answers: ResolutionLog = new Map()
      const modules = changedModules(log, resolver, answers)
      if (!modules) return
      fresh = answers
      return rowsReading(current, committed, modules, log, toId)
    }
    slots.reserve(
      {
        roots: [
          ...new Set([
            resolve(cwd, 'src'),
            resolve(cwd, 'app'),
            resolve(root, 'src'),
            resolve(root, 'app'),
          ]),
        ],
        entries:
          typeof entry === 'function'
            ? []
            : Object.values(entry ?? {}).flatMap(({ import: requests = [] }) =>
                requests.map((request) => ({ request, context: root })),
              ),
        include: options.include,
        cwd: root,
        tsconfigPath: resolve(root, 'tsconfig.json'),
        package: options.package,
        importAliases,
        toId,
        conditions,
        ...(readSource ? { readSource } : {}),
      },
      {
        beforeReserve,
        inventory,
        singleCss: options.singleCss,
        importMainCssInCode: false,
        importMainCssInCss: true,
        cssDir: ({ physicalPath }) => {
          const directory = relative(
            dirname(physicalPath),
            options.cssDir,
          ).replaceAll('\\', '/')
          return directory.startsWith('./') ? directory : `./${directory}`
        },
        ...(incremental ? { affected } : {}),
      },
    )
    // The rows extracted again resolved their imports anew
    log = fresh ? new Map([...fresh, ...batch]) : batch
    reservedAt = now
  }
}
