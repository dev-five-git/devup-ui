import type {
  ReservationDiscoveryOptions,
  ReservationInput,
  ReservationInventory,
  ReservationResolutions,
} from './reservation-discovery'
import { collectReservationInputs } from './reservation-discovery'
import type { WasmImportAliases } from './types'

export type ReservationRow = readonly [
  filename: string,
  code: string,
  cssDir: string,
]

export interface ReservationEngine {
  reserveClassSlots(
    rows: readonly ReservationRow[],
    packageName: string,
    singleCss: boolean,
    importMainCssInCode: boolean,
    importMainCssInCss: boolean,
    importAliases: Readonly<WasmImportAliases>,
  ): readonly string[] | void
}

export type ReservationBatchOptions = {
  /** Synchronous metadata installation after memoization, before scratch extraction. */
  readonly beforeReserve?: (inventory: ReservationInventory) => void
  /**
   * What `collectReservationInputs` just returned for the same discovery
   * options, so the reservation does not discover the files again
   */
  readonly inventory?: ReservationInventory
  readonly singleCss: boolean
  readonly importMainCssInCode: boolean
  readonly importMainCssInCss: boolean
  readonly cssDir: (input: ReservationInput) => string
  /**
   * The filenames of the rows to extract again instead of every row, or
   * `undefined` to reserve every row. Asked only while nothing invalidated the
   * committed reservation and it was made with the same settings. The picked
   * rows must reserve what every row would: every other row extracts as it
   * last did, so it hands out no new slot. An empty set reserves nothing.
   */
  readonly affected?: (
    committed: CommittedRows,
    current: CommittedRows,
  ) => ReadonlySet<string> | undefined
}

/** A discovery and the rows made of it */
export type CommittedRows = {
  readonly inventory: ReservationInventory
  readonly rows: readonly ReservationRow[]
}

export interface SharedSlotReservation {
  readonly dependencies: readonly string[]
  readonly packageManifests: readonly string[]
  /**
   * The component-selector markers the last reservation's styles select, or
   * `undefined` until an engine reports them
   */
  readonly markerSelections: readonly string[] | undefined
  /** The ids the last reservation extracted */
  readonly reservedIds: readonly string[]
  invalidate(): void
  reserve(
    discovery: ReservationDiscoveryOptions,
    options: ReservationBatchOptions,
  ): boolean
}

type Committed = {
  readonly inventory: ReservationInventory
  readonly rows: readonly ReservationRow[]
  readonly selections: readonly string[] | undefined
  readonly packageName: string
  readonly aliases: Readonly<WasmImportAliases>
  readonly singleCss: boolean
  readonly importMainCssInCode: boolean
  readonly importMainCssInCss: boolean
}

function sameSources(
  current: ReadonlyMap<string, string>,
  previous: ReadonlyMap<string, string>,
): boolean {
  return (
    current.size === previous.size &&
    [...current].every(([path, code]) => previous.get(path) === code)
  )
}

function sameRows(
  current: readonly ReservationRow[],
  previous: readonly ReservationRow[],
): boolean {
  return (
    current.length === previous.length &&
    current.every((row, index) =>
      row.every((value, field) => previous[index]?.[field] === value),
    )
  )
}

function sameResolutions(
  current: ReservationResolutions,
  previous: ReservationResolutions,
): boolean {
  return (
    current.entries.length === previous.entries.length &&
    current.entries.every(
      (target, index) => previous.entries[index] === target,
    ) &&
    current.imports.size === previous.imports.size &&
    [...current.imports].every(([importer, targets]) => {
      const prior = previous.imports.get(importer)
      return prior !== undefined && sameSources(targets, prior)
    })
  )
}

function sameAliases(
  current: Readonly<WasmImportAliases>,
  previous: Readonly<WasmImportAliases>,
): boolean {
  const keys = Object.keys(current)
  return (
    keys.length === Object.keys(previous).length &&
    keys.every((key) => current[key] === previous[key])
  )
}

/** Adapter-local revisions; an invalidation refreshes the entire closed inventory. */
export function createSharedSlotReservation(
  engine: ReservationEngine,
): SharedSlotReservation {
  let committed: Committed | undefined
  let dirty = true
  return {
    get dependencies() {
      return committed?.inventory.dependencies ?? []
    },
    get packageManifests() {
      return committed?.inventory.packageManifests ?? []
    },
    get markerSelections() {
      return committed?.selections
    },
    get reservedIds() {
      return committed?.rows.map(([filename]) => filename) ?? []
    },
    invalidate() {
      dirty = true
    },
    reserve(discovery, options) {
      const inventory = options.inventory ?? collectReservationInputs(discovery)
      const manifests = committed?.inventory.packageManifests ?? []
      const rows: readonly ReservationRow[] = inventory.inputs.map(
        (input) => [input.filename, input.code, options.cssDir(input)] as const,
      )
      const settled =
        !dirty &&
        committed !== undefined &&
        committed.packageName === discovery.package &&
        committed.singleCss === options.singleCss &&
        committed.importMainCssInCode === options.importMainCssInCode &&
        committed.importMainCssInCss === options.importMainCssInCss &&
        sameAliases(discovery.importAliases, committed.aliases)
      const picked =
        settled && committed && options.affected
          ? options.affected(committed, { inventory, rows })
          : undefined
      if (committed && picked) {
        if (picked.size === 0) {
          committed = { ...committed, inventory, rows }
          return false
        }
        options.beforeReserve?.(inventory)
        engine.reserveClassSlots(
          rows.filter(([filename]) => picked.has(filename)),
          discovery.package,
          options.singleCss,
          options.importMainCssInCode,
          options.importMainCssInCss,
          discovery.importAliases,
        )
        // What the rows left out select is not known
        committed = { ...committed, inventory, rows, selections: undefined }
        return true
      }
      if (
        settled &&
        committed &&
        !options.affected &&
        inventory.packageManifests.length === manifests.length &&
        inventory.packageManifests.every(
          (path, index) => path === manifests[index],
        ) &&
        sameResolutions(
          inventory.resolutions,
          committed.inventory.resolutions,
        ) &&
        sameSources(inventory.sources, committed.inventory.sources) &&
        sameRows(rows, committed.rows)
      )
        return false
      options.beforeReserve?.(inventory)
      const selections = engine.reserveClassSlots(
        rows,
        discovery.package,
        options.singleCss,
        options.importMainCssInCode,
        options.importMainCssInCss,
        discovery.importAliases,
      )
      committed = {
        inventory,
        rows,
        selections: selections ?? undefined,
        packageName: discovery.package,
        aliases: { ...discovery.importAliases },
        singleCss: options.singleCss,
        importMainCssInCode: options.importMainCssInCode,
        importMainCssInCss: options.importMainCssInCss,
      }
      dirty = false
      return true
    },
  }
}
