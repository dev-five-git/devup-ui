import { dirname, relative, resolve } from 'node:path'

import {
  collectReservationInputs,
  createSharedSlotReservation,
  createStructureTracker,
  type DevupCompiler,
  extractedNeedles,
  type ReservationInventory,
  type WasmImportAliases,
} from '@devup-ui/plugin-utils'
import type { Rspack } from '@rsbuild/core'

import type { DevupUIRsbuildPluginOptions } from './plugin'

type CompilerEntry =
  Rspack.Configuration['entry'] | Rspack.Compiler['options']['entry']

type EntryConfig = {
  readonly entry?: CompilerEntry
  readonly context?: string | undefined
}

export function staticEntries(entry: CompilerEntry): string[] {
  if (typeof entry === 'function' || entry === undefined) return []
  if (typeof entry === 'string') return [entry]
  if (Array.isArray(entry)) return entry
  return Object.values(entry).flatMap((value) =>
    typeof value === 'object' && !Array.isArray(value)
      ? [value.import ?? []].flat()
      : [value].flat(),
  )
}

export function createReservation(
  options: Pick<
    DevupUIRsbuildPluginOptions,
    'package' | 'include' | 'cssDir' | 'singleCss'
  > & {
    readonly root: string
    readonly atomMode: boolean
    readonly importAliases: WasmImportAliases
    /** Handed the inventory of each reservation whose files changed, first */
    readonly beforeReserve?: (inventory: ReservationInventory) => void
    /**
     * Once the files the reservation finds, what they import or the packages
     * they name change, set the engine up again as a fresh start does.
     * Returns whether it did; the reservation then reserves every file.
     */
    readonly restructure?: () => boolean
  },
  compiler: Pick<DevupCompiler, 'reserveClassSlots'>,
) {
  const slots = createSharedSlotReservation(compiler)
  const structure = createStructureTracker(() =>
    extractedNeedles(options.package, options.importAliases),
  )
  const roots = new Set(
    [process.cwd(), options.root].flatMap((root) =>
      ['src', 'app'].map((name) => resolve(root, name)),
    ),
  )
  const compilers = new Map<string, { readonly options: EntryConfig }>()
  return {
    trackCompiler(owner: string, compiler: { readonly options: EntryConfig }) {
      compilers.set(owner, compiler)
    },
    invalidate: slots.invalidate,
    reserve() {
      const discovery = {
        roots: [...roots],
        entries: [...compilers.values()].flatMap(({ options: config }) =>
          staticEntries(config.entry).map((request) => ({
            request,
            context: config.context ?? options.root,
          })),
        ),
        include: options.include,
        cwd: options.root,
        tsconfigPath: resolve(options.root, 'tsconfig.json'),
        package: options.package,
        importAliases: options.importAliases,
        toId: (path: string) =>
          options.atomMode ? path.replaceAll('\\', '/') : path,
      }
      const inventory = collectReservationInputs(discovery)
      if (structure.changed(inventory) && options.restructure?.())
        slots.invalidate()
      return slots.reserve(discovery, {
        inventory,
        beforeReserve: options.beforeReserve,
        singleCss: options.singleCss,
        importMainCssInCode: options.atomMode,
        importMainCssInCss: !options.atomMode,
        cssDir: ({ physicalPath }) => {
          const directory = relative(
            dirname(physicalPath),
            options.cssDir,
          ).replaceAll('\\', '/')
          return directory.startsWith('./') ? directory : `./${directory}`
        },
      })
    },
  }
}
