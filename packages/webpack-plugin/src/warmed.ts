/** What the warm-up extracted one source file into */
export interface WarmedOutput {
  /** The source it extracted */
  readonly source: string
  /** The other inputs of the extraction (see `extractionKey`) */
  readonly key: string
  readonly code: string
  readonly map: string | undefined
  readonly cssFile: string | undefined
  readonly dependencies: readonly string[]
  readonly givenMarkers: readonly string[]
  readonly selectedMarkers: readonly string[]
}

declare global {
  var __devupUiWarmed: WeakMap<object, Map<string, WarmedOutput>> | undefined
}

/**
 * What the warm-up of the build running on `engine` extracted, by extraction
 * id. The engine already holds those styles, so the loader of a file whose
 * source and inputs are the same takes the output instead of extracting it
 * again. The plugin and its loaders load as separate modules, so the record
 * lives on `globalThis`.
 */
export function warmedOutputs(engine: object): Map<string, WarmedOutput> {
  globalThis.__devupUiWarmed ??= new WeakMap()
  let warmed = globalThis.__devupUiWarmed.get(engine)
  if (!warmed) {
    warmed = new Map()
    globalThis.__devupUiWarmed.set(engine, warmed)
  }
  return warmed
}

/** The inputs of an extraction besides the id and the source */
export function extractionKey(
  libPackage: string,
  relCssDir: string,
  singleCss: boolean,
  importAliases: object,
  root: string,
  conditions: readonly string[] | undefined,
): string {
  return JSON.stringify([
    libPackage,
    relCssDir,
    singleCss,
    importAliases,
    root,
    conditions ?? null,
  ])
}
