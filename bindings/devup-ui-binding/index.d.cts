export class Output {
  private constructor()
  free(): void
  [Symbol.dispose](): void
  readonly code: string
  readonly cssFile: string | undefined
  readonly css: string | undefined
  /** Whether `css` is defined, without serializing the stylesheet. */
  readonly hasCss: boolean
  /** Each access returns an independent array; mutating it does not change native state. */
  readonly dependencies: string[]
  /** Marker classes the source's components render with, for component selectors. */
  readonly givenMarkers: string[]
  /** Marker classes the source's styles select components by. */
  readonly selectedMarkers: string[]
  readonly map: string | undefined
  readonly updatedBaseStyle: boolean
}

// Positional signatures intentionally match the existing 36-name compiler ABI.
export function codeExtract(
  filename: string,
  code: string,
  packageName: string,
  cssDir: string,
  singleCss: boolean,
  importMainCssInCode: boolean,
  importMainCssInCss: boolean,
  importAliases: unknown,
): Output
export function codeExtractWithoutSourceMap(
  filename: string,
  code: string,
  packageName: string,
  cssDir: string,
  singleCss: boolean,
  importMainCssInCode: boolean,
  importMainCssInCss: boolean,
  importAliases: unknown,
): Output
/**
 * Compile a source for React Native on `platform`: Devup UI elements become
 * React Native components whose styles are hoisted into one
 * `StyleSheet.create`. No CSS is emitted (`css` and `cssFile` are undefined);
 * `runtime: false` makes what needs the React Native runtime a build error,
 * and `reanimated: false`, telling the app lacks react-native-reanimated,
 * makes animations and transitions one.
 */
export function codeExtractNative(
  filename: string,
  code: string,
  packageName: string,
  platform: 'ios' | 'android' | 'web',
  runtime: boolean,
  reanimated: boolean,
): Output
/** Create an engine session with a clean state; select it before each call. */
export function createSession(): number
/** Drop a session and its state; dropping the live one makes session 0 live. */
export function dropSession(id: number): boolean
export function exportCanonicalMap(): string
export function exportClassMap(): string
export function exportFileMap(): string
export function exportSheet(): string
/**
 * Extract many `[filename, code, cssDir]` sources as calling `codeExtract`
 * (or `codeExtractWithoutSourceMap`) on each in order would, on worker
 * threads. Each result is the source's output, whose `css` is never kept, or
 * the error extracting it failed with.
 *
 * `threads` is the number of worker threads, from 1 up to 8. Leave it out, or
 * pass anything but a whole number from 1 up, for the default: the cores, at
 * most 8.
 */
export function extractBatch(
  rows: readonly (readonly [string, string, string])[],
  packageName: string,
  singleCss: boolean,
  importMainCssInCode: boolean,
  importMainCssInCss: boolean,
  importAliases: unknown,
  sourceMap: boolean,
  threads?: number | null,
): (Output | Error)[]
export function getCss(
  fileNum: number | null | undefined,
  importMainCss: boolean,
): string
export function getDefaultTheme(): string | undefined
export function getPrefix(): string | undefined
export function getThemeInterface(
  packageName: string,
  color: string,
  typography: string,
  length: string,
  shadows: string,
  theme: string,
): string
export function getUnreservedClassSlotCount(): number
export function hasDevupUI(
  filename: string,
  code: string,
  packageName: string,
  importAliases: unknown,
): boolean
export function importCanonicalMap(value: unknown): void
export function importClassMap(value: unknown): void
export function importFileMap(value: unknown): void
export function importFileRoutes(value: unknown): void
export function importSheet(value: unknown): void
export function isDebug(): boolean
/** Whether emitted stylesheets start with the license banner (on by default). */
export function isLicenseBanner(): boolean
export function registerShorthands(value: unknown): void
export function registerTheme(value: unknown): void
/** Forget a deleted source file's own styles; whether the sheet changed. */
export function removeFile(filename: string): boolean
export function reserveClassSlots(
  rows: unknown,
  packageName: string,
  singleCss: boolean,
  importMainCssInCode: boolean,
  importMainCssInCss: boolean,
  importAliases: unknown,
): string[]
export function resetBuildState(): void
export function resetStateForTesting(): void
export function seedFileMap(files: string[]): void
/** Make a session live: later calls work on its state until another is selected. */
export function selectSession(id: number): void
export function setAtomHoist(threshold?: number | null): void
export function setDebug(debug: boolean): void
/** Turn the license banner of emitted stylesheets on or off. */
export function setLicenseBanner(enabled: boolean): void
export function setModuleResolver(
  resolver?:
    | ((
        specifier: string,
        importer: string,
      ) => { readonly path: string; readonly code: string } | null | undefined)
    | null,
): void
export function setPrefix(prefix?: string | null): void
export function setStylexStyleResolution(
  resolution?:
    | 'property-specificity'
    | 'application-order'
    | 'legacy-expand-shorthands'
    | null,
): void
