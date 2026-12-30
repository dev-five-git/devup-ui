import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { deserialize, serialize } from 'node:v8'

import {
  buildCanonicalMap,
  buildStaticImportGraph,
  collectNumberedFiles,
  computeCompiledFiles,
  createCompatTypes,
  createNodeModulesExcludeRegex,
  createSharedSlotReservation,
  createThemeInterfaceArgs,
  extractedNeedles,
  findTailwindCss,
  loadDevupConfigSync,
  mergeImportAliases,
  normalizeShorthands,
  normalizeStylexOptions,
  prefetchSourceFiles,
  readJsxImportSource,
  readSource,
  seedFileNumbers,
  type SourceCache,
  type StaticImportGraph,
  type WasmImportAliases,
  withSourceCache,
} from '@devup-ui/plugin-utils'
// The published declarations name only these: `next.config.ts` type-checks
// against them, so they come from the entry that loads nothing else
import type {
  DevupCompiler,
  DevupUIBasePluginOptions,
} from '@devup-ui/plugin-utils/types'
import { type NextConfig } from 'next'

import {
  type CoordinatorOptions,
  openCoordinatorCompiler,
  type PrewarmedOutput,
  startCoordinator,
  takeExtractOutput,
} from './coordinator'
import {
  removeStalePortFile,
  removeStaleStateDirs,
  resolveCoordinatorPortFile,
  resolveStateDir,
} from './coordinator-port'
import {
  collectCompiledMdxFiles,
  collectNumberedMdxFiles,
  listMdxFiles,
} from './mdx'
import { collectProductionPrewarmFiles, extractPrewarmSources } from './prewarm'
import { elapsedMs, profileStart, reportProfile } from './profile'
import { readSessionState, writeSessionStateSync } from './session-state'
import { isSingleRouteApp } from './single-route'
import { sourceSignature, type StructurePlan } from './structure'
import {
  assertSkippedFilesUnchanged,
  collectUnchangedFiles,
  createUnchangedFilesRegex,
  type SkippedFileOutput,
} from './turbo-skip'
import { loadWasm, loadWebpackPlugin } from './wasm'

/** Options accepted by the Next.js integration. */
export type DevupUINextPluginOptions = Partial<DevupUIBasePluginOptions> & {
  /**
   * Atom-level route-aware hoisting threshold for webpack (default 2; 0 disables).
   * Turbopack keeps per-file names until shared class-slot reservation lands in
   * #752; explicit finite positive requests warn once. Ignored in singleCss mode.
   *
   * A production webpack build counts the root `layout` (or `pages/_app`),
   * which wraps every route, with those routes rather than as a route of its
   * own, so what it imports joins the shared `devup-ui.css`. A nested layout
   * stays a route of its own.
   */
  atomHoist?: number
}

type TurboRules = NonNullable<NonNullable<NextConfig['turbopack']>['rules']>

interface ProductionTurboSetupCache {
  defaultTheme?: string
  key: string
  owner: string
  rules: TurboRules
  token: string
}

const productionTurboSetupTokenEnv = 'DEVUP_UI_TURBO_SETUP_TOKEN'
let productionTurboSetupOwner = `${performance.timeOrigin}-${Math.random()}`

function consumeProductionTurboSetup(
  key: string,
  filename: string,
): ProductionTurboSetupCache | undefined {
  const token = process.env[productionTurboSetupTokenEnv]
  if (!token) return undefined
  try {
    const cached = deserialize(readFileSync(filename)) as
      ProductionTurboSetupCache | undefined
    if (
      !cached ||
      cached.key !== key ||
      cached.owner === productionTurboSetupOwner ||
      cached.token !== token
    ) {
      return undefined
    }
    delete process.env[productionTurboSetupTokenEnv]
    try {
      unlinkSync(filename)
    } catch {
      // The handoff is single-use even if cleanup fails.
    }
    return cached
  } catch {
    return undefined
  }
}

function storeProductionTurboSetup(
  filename: string,
  cache: Omit<ProductionTurboSetupCache, 'owner' | 'token'>,
): void {
  const token = `${process.pid}-${performance.now()}-${Math.random()}`
  try {
    writeFileSync(
      filename,
      serialize({
        ...cache,
        owner: productionTurboSetupOwner,
        token,
      } satisfies ProductionTurboSetupCache),
    )
    process.env[productionTurboSetupTokenEnv] = token
  } catch {
    delete process.env[productionTurboSetupTokenEnv]
  }
}

/** @internal Reproduce Next's isolated config-module reload in unit tests. */
export function reloadTurboSetupModuleForTesting(): void {
  productionTurboSetupOwner = `${performance.timeOrigin}-${Math.random()}`
}

/** @internal Keep the process-global one-build handoff isolated between tests. */
export function resetTurboSetupCacheForTesting(): void {
  delete process.env[productionTurboSetupTokenEnv]
  productionTurboSetupOwner = `${performance.timeOrigin}-${Math.random()}`
}

/** The setups still running after their config returned. */
const pendingSetups = new Set<Promise<void>>()

/**
 * The coordinator setup the config defers: profiled, and failing with an
 * error that says it is the setup that failed.
 */
function deferredSetup<T>(setup: () => T): () => T {
  return () => {
    const startedAt = profileStart()
    let result: T
    try {
      result = setup()
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error)
      throw new Error(`[devup-ui] Turbopack setup failed: ${cause}`, {
        cause: error,
      })
    }
    reportProfile('next.deferredSetup', { durationMs: elapsedMs(startedAt) })
    return result
  }
}

/**
 * Report a failed setup once, so it is not missed when no loader runs to
 * report it, and keep track of it for tests.
 */
function watchSetup(ready: Promise<void>): void {
  const settled = ready.catch((error: unknown) => console.error(error))
  pendingSetups.add(settled)
  void settled.then(() => pendingSetups.delete(settled))
}

/** @internal Wait for every setup still running, failed or not. */
export async function settleTurboSetupsForTesting(): Promise<void> {
  await Promise.allSettled([...pendingSetups])
}

/**
 * The directory Next reads routes from: the project root when it holds `app`
 * or `pages`, otherwise `src`, as Next itself decides.
 */
function sourceDir(cwd: string): string {
  return ['app', 'pages'].some((dir) => existsSync(resolve(cwd, dir)))
    ? cwd
    : resolve(cwd, 'src')
}

/**
 * Start reading the project's sources into `cache`, several at once and
 * without blocking, so the deferred setup finds them there instead of reading
 * them one by one on the thread Next starts up on. It covers the directories
 * the import graph, the file numbering and the reservation list. Never fails:
 * the setup reads what is missing itself, as without it.
 */
function prefetchSetupSources(cache: SourceCache): Promise<void> {
  const cwd = process.cwd()
  return prefetchSourceFiles(
    [
      sourceDir(cwd),
      ...['src', 'app', 'pages'].map((dir) => resolve(cwd, dir)),
    ],
    cache,
  )
}

/** A setup step that failed but leaves a working, less exact build. */
function setupWarning(step: string, error: unknown, impact: string): string {
  const cause = error instanceof Error ? error.message : String(error)
  return `[devup-ui] Turbopack ${step} failed: ${cause}. ${impact}`
}

/**
 * Restore the sheet, class map and file map an earlier dev session left in
 * `distDir`, all together or none: a mix of one session's sheet with another
 * session's (or no) class names would give new styles names that clash with
 * restored ones. A missing or unreadable file starts fresh (first run); state
 * that does not import (another release wrote it) or whose files are not one
 * write's (see `readSessionState`) is dropped and starts fresh.
 *
 * Returns the restored source files that no longer exist: they were deleted
 * or renamed while no coordinator ran, so nothing extracts them again and the
 * engine forgets them here.
 */
export function restoreSessionState(
  wasm: Pick<
    DevupCompiler,
    | 'importSheet'
    | 'importClassMap'
    | 'importFileMap'
    | 'removeFile'
    | 'resetBuildState'
  >,
  // `SessionStateFiles`, spelled out so the published declarations do not
  // load `./session-state`
  files: readonly [string, string, string],
  cwd: string = process.cwd(),
): string[] {
  const state = readSessionState(files)
  if (state === undefined) return []
  try {
    if (state === null) throw new Error('mixed state')
    wasm.importSheet(state[0])
    wasm.importClassMap(state[1])
    wasm.importFileMap(state[2])
  } catch {
    wasm.resetBuildState()
    return []
  }
  const removed = restoredSources(state[0], state[2]).filter(
    (file) => !existsSync(resolve(cwd, file)),
  )
  for (const file of removed) wasm.removeFile(file)
  return removed
}

/**
 * Drop the styles of the source files deleted since: the files a restore
 * drops (see `restoreSessionState`), dropped from the state the engine
 * holds. Returns them.
 */
export function removeGoneSources(
  wasm: Pick<DevupCompiler, 'exportSheet' | 'exportFileMap' | 'removeFile'>,
  cwd: string = process.cwd(),
): string[] {
  const removed = restoredSources(
    JSON.parse(wasm.exportSheet()),
    JSON.parse(wasm.exportFileMap()),
  ).filter((file) => !existsSync(resolve(cwd, file)))
  for (const file of removed) wasm.removeFile(file)
  return removed
}

/**
 * The source files a restored state holds styles of: those with a file number
 * of their own, and those that wrote global CSS.
 */
function restoredSources(sheet: unknown, fileMap: unknown): string[] {
  const files = new Set(
    fileMap !== null && typeof fileMap === 'object' ? Object.keys(fileMap) : [],
  )
  const globalCssFiles =
    sheet !== null && typeof sheet === 'object'
      ? (sheet as { global_css_files?: unknown }).global_css_files
      : undefined
  if (Array.isArray(globalCssFiles))
    for (const file of globalCssFiles)
      if (typeof file === 'string') files.add(file)
  return [...files]
}

interface SharedSlotOptions {
  libPackage: string
  include: string[]
  importAliases: WasmImportAliases
  cssDir: string
  singleCss: boolean
}

/**
 * Reserve the class slots files share, in path order, with the filenames and
 * CSS directories the coordinator extracts them with.
 */
function reserveSharedSlots(
  wasm: Pick<DevupCompiler, 'reserveClassSlots'>,
  { libPackage, include, importAliases, cssDir, singleCss }: SharedSlotOptions,
): void {
  const cwd = process.cwd()
  try {
    createSharedSlotReservation(wasm).reserve(
      {
        roots: ['src', 'app', 'pages'].map((dir) => resolve(cwd, dir)),
        include,
        cwd,
        tsconfigPath: resolve(cwd, 'tsconfig.json'),
        package: libPackage,
        importAliases,
        toId: (path) => relative(cwd, path).replaceAll('\\', '/'),
      },
      {
        singleCss,
        importMainCssInCode: false,
        importMainCssInCss: true,
        cssDir: ({ physicalPath }) =>
          `./${relative(dirname(physicalPath), cssDir).replaceAll('\\', '/')}`,
      },
    )
  } catch (error) {
    // Best-effort; shared slots fall back to arrival order.
    console.warn(
      setupWarning(
        'shared class-slot reservation',
        error,
        'Classes several files share take their names in the order `next dev` extracts them, so they can differ between dev sessions.',
      ),
    )
  }
}

/**
 * Devup UI Next Plugin
 * @param config
 * @param options
 * @constructor
 */
export function DevupUI(
  config: NextConfig,
  options: DevupUINextPluginOptions = {},
): NextConfig {
  const normalizedShorthands = normalizeShorthands(options.shorthands ?? {})
  const styleResolution = normalizeStylexOptions(options.stylex)
  const engine = options.engine === undefined ? 'native' : options.engine
  const pluginStartedAt = profileStart()
  const isTurbo =
    process.env.TURBOPACK === '1' || process.env.TURBOPACK === 'auto'
  // turbopack is now stable, TURBOPACK is set to auto without any flags
  if (isTurbo) {
    config ??= {}
    config.turbopack ??= {}
    config.turbopack.rules ??= {}
    const {
      package: libPackage = '@devup-ui/react',
      distDir = 'df',
      cssDir = resolve(distDir, 'devup-ui'),
      singleCss: requestedSingleCss,
      devupFile = 'devup.json',
      include = [],
      prefix,
      debug = false,
      licenseBanner = true,
      atomHoist,
      importAliases: userImportAliases,
    } = options

    const requestedAtomHoist =
      !requestedSingleCss &&
      atomHoist !== undefined &&
      Number.isFinite(atomHoist) &&
      atomHoist > 0
    const importAliases = mergeImportAliases(
      userImportAliases,
      readJsxImportSource(),
    )
    const watch = process.env.NODE_ENV === 'development'
    // A production build leaves the loader out for files extracting leaves as
    // they are (see `collectUnchangedFiles`)
    const skipUnchanged = !watch && process.env.DEVUP_UI_TURBOPACK_SKIP !== '0'
    const sourceMap = watch || config.productionBrowserSourceMaps === true
    const coordinatorPortFile = resolveCoordinatorPortFile(distDir)
    // Another live `next dev`/`next build` on this distDir keeps its state;
    // this process then writes its own (see resolveStateDir).
    const stateDir = resolveStateDir(distDir, coordinatorPortFile)
    const sheetFile = join(stateDir, 'sheet.json')
    const classMapFile = join(stateDir, 'classMap.json')
    const fileMapFile = join(stateDir, 'fileMap.json')
    const canonicalMapFile = join(stateDir, 'canonicalMap.json')
    // Under `next dev`, each loader depends on a file here, so the
    // coordinator can run it again (see `stampFile`)
    const stampDir = join(stateDir, 'stamps')
    const gitignoreFile = join(distDir, '.gitignore')
    const setupHandoffFile = join(stateDir, 'setup.bin')
    // Next loads next.config twice for a production Turbopack build in isolated
    // module contexts, but both evaluations share the same process. Hand the
    // completed first setup to exactly one different module instance so the
    // second load does not rescan/reparse sources, re-extract them, or restart
    // the coordinator. Calls from the same module instance never reuse it,
    // which avoids turning this into a general cross-build cache.
    const productionSetupKey = JSON.stringify({
      atomHoist: requestedAtomHoist ? atomHoist : 0,
      cwd: process.cwd(),
      cssDir,
      debug,
      devupFile,
      distDir,
      engine,
      hoistV: process.env.DEVUP_HOIST_V,
      importAliases,
      include,
      libPackage,
      licenseBanner,
      prefix,
      shorthands: normalizedShorthands,
      singleCss: requestedSingleCss,
      skipUnchanged,
      sourceMap,
      styleResolution,
    })
    const cachedSetup = watch
      ? undefined
      : consumeProductionTurboSetup(productionSetupKey, setupHandoffFile)
    if (cachedSetup) {
      if (cachedSetup.defaultTheme) {
        process.env.DEVUP_UI_DEFAULT_THEME = cachedSetup.defaultTheme
        config.env ??= {}
        Object.assign(config.env, {
          DEVUP_UI_DEFAULT_THEME: cachedSetup.defaultTheme,
        })
      }
      Object.assign(config.turbopack.rules, cachedSetup.rules)
      reportProfile('next.setup', {
        cacheHit: true,
        durationMs: elapsedMs(pluginStartedAt),
        pid: process.pid,
        watch,
      })
      return config
    }
    if (requestedAtomHoist) {
      console.warn(
        '[devup-ui] Turbopack atomHoist is unavailable until shared class-slot reservation lands in #752; keeping per-file names.',
      )
    }
    if (!existsSync(distDir))
      mkdirSync(distDir, {
        recursive: true,
      })
    if (!existsSync(cssDir))
      mkdirSync(cssDir, {
        recursive: true,
      })
    if (!existsSync(gitignoreFile)) writeFileSync(gitignoreFile, '*')
    removeStaleStateDirs(distDir)
    if (stateDir !== distDir) mkdirSync(stateDir, { recursive: true })
    if (watch) mkdirSync(stampDir, { recursive: true })

    // The engine is shared by every Next app in this process; this app works
    // on an engine session of its own, so another app's setup or extraction
    // never changes its numbering, sheet, theme or settings.
    const wasm = openCoordinatorCompiler(distDir, loadWasm(engine))
    const {
      exportClassMap,
      exportFileMap,
      exportSheet,
      getCss,
      getDefaultTheme,
      getThemeInterface,
      importCanonicalMap,
      registerShorthands,
      registerTheme,
      setDebug,
      setLicenseBanner,
      setPrefix,
      setStylexStyleResolution,
    } = wasm

    registerShorthands(normalizedShorthands)
    setStylexStyleResolution(styleResolution)

    writeFileSync(
      join(distDir, 'compat.d.ts'),
      createCompatTypes(importAliases),
    )
    // Registers the theme and returns every file it was read from: devup.json,
    // the configs it extends and the project's Tailwind CSS.
    const registerProjectTheme = () => {
      const inputs = new Set<string>()
      const devupConfig = loadDevupConfigSync(devupFile, inputs)
      const tailwind = findTailwindCss(devupConfig)
      const theme: any = tailwind
        ? { ...devupConfig.theme, tailwindCss: tailwind.css }
        : (devupConfig.theme ?? {})
      registerTheme(theme)
      const themeInterface = getThemeInterface(
        ...createThemeInterfaceArgs(libPackage),
      )
      // Written even when empty, so tokens removed from the theme leave no
      // stale declarations behind.
      writeFileSync(join(distDir, 'theme.d.ts'), themeInterface)
      return { theme, files: [...inputs, ...(tailwind?.files ?? [])] }
    }
    // Before the config returns: `next build` type-checks a Pages Router app
    // against `theme.d.ts` before it compiles anything, the default theme goes
    // into `config.env`, and a theme the engine rejects fails the config.
    const { theme, files: themeFiles } = registerProjectTheme()
    // for theme script
    const defaultTheme = getDefaultTheme()
    if (defaultTheme) {
      process.env.DEVUP_UI_DEFAULT_THEME = defaultTheme
      config.env ??= {}
      Object.assign(config.env, {
        DEVUP_UI_DEFAULT_THEME: defaultTheme,
      })
    }
    // disable turbo parallel
    const excludeRegex = createNodeModulesExcludeRegex(include)

    // Next reads the rules before the deferred setup runs, so the files the
    // loader is left out for are chosen now, from the import graph the setup
    // then goes on with instead of building it again; the files it read stay
    // cached for the setup as well.
    const sourceCache: SourceCache = new Map()
    let preparedGraph: StaticImportGraph | undefined
    let skippedFiles: string[] = []
    if (skipUnchanged) {
      const skipStartedAt = profileStart()
      try {
        withSourceCache(
          () => {
            const cwd = process.cwd()
            const graph = buildStaticImportGraph(
              sourceDir(cwd),
              resolve(cwd, 'tsconfig.json'),
            )
            skippedFiles = collectUnchangedFiles({
              cwd,
              graph,
              needles: extractedNeedles(libPackage, importAliases),
              importAliases,
            })
            preparedGraph = graph
          },
          sourceCache,
          { snapshot: true },
        )
      } catch {
        // The setup builds the graph again and reports what fails; every
        // file keeps the loader.
        skippedFiles = []
      }
      reportProfile('next.skipUnchanged', {
        durationMs: elapsedMs(skipStartedAt),
        files: skippedFiles.length,
      })
    }

    // Everything else the coordinator needs (the restored state, the import
    // graph, file numbers, the production prewarm) only matters once a loader
    // asks it for something. It runs after the config returns, while Next goes
    // on starting up; the coordinator listens now and holds each request
    // until it is done (see `PendingCoordinatorOptions`).
    const setupCoordinator = (): CoordinatorOptions => {
      // Import previous session state to handle Turbopack persistent cache.
      // When the dev server restarts, Turbopack may skip re-running loaders for
      // unchanged files. Without importing previous state, the coordinator's
      // WASM starts empty and CSS for cached files would be missing.
      // Always restore from the shared `distDir` state: a process writing its
      // own state dir still starts from what the cache was built against.
      const removedSources = restoreSessionState(wasm, [
        join(distDir, 'sheet.json'),
        join(distDir, 'classMap.json'),
        join(distDir, 'fileMap.json'),
      ])
      // The coordinator only writes state once something is extracted again,
      // so a restart that extracts nothing would restore the deleted files'
      // styles every time.
      if (removedSources.length > 0) {
        try {
          writeSessionStateSync(
            [sheetFile, classMapFile, fileMapFile],
            [exportSheet(), exportClassMap(), exportFileMap()],
          )
        } catch (error) {
          console.warn(
            setupWarning(
              'state write',
              error,
              'The styles of deleted files are dropped from this session, and are dropped again on the next start.',
            ),
          )
        }
      }
      // After the restore: dropping a state that does not import resets these.
      setPrefix(prefix ?? null)
      setDebug(debug)
      setLicenseBanner(licenseBanner)
      // Again after the restore, since importSheet replaces the entire sheet
      // including its theme.
      registerTheme(theme)

      // Collapse and legacy whole-file hoisting remain independent of the
      // deferred Turbopack atom reservation. Never install atom
      // reach/threshold without it.
      // Handed to the coordinator for per-bucket completion. Stays `{}` if the
      // best-effort pre-pass fails.
      let canonicalMap: Record<string, string> = {}
      // Every runtime file the bundler will compile (cwd-relative POSIX) — the
      // deterministic base-css completion signal handed to the coordinator.
      // Stays `[]` (idle fallback) when no routes are detected or the pre-pass
      // fails.
      let expectedBaseFiles: string[] = []
      let staticGraph: StaticImportGraph | undefined
      // A one-route production build gets one stylesheet, unless asked otherwise
      let singleRoute = false
      // Plan the canonical map from the import graph of the sources on disk:
      // at the start, and under `next dev` again whenever it changes
      const planGraph = (prepared?: StaticImportGraph) => {
        canonicalMap = {}
        expectedBaseFiles = []
        staticGraph = undefined
        const graphStartedAt = profileStart()
        try {
          const srcDir = sourceDir(process.cwd())
          const tsconfigPath = resolve(process.cwd(), 'tsconfig.json')
          const cwd = process.cwd()
          // One scan+parse of the source tree, shared by all three consumers
          // below; a production build already made it for the rules.
          const graph = prepared ?? buildStaticImportGraph(srcDir, tsconfigPath)
          staticGraph = graph
          singleRoute =
            !watch &&
            requestedSingleCss === undefined &&
            isSingleRouteApp(srcDir, graph)
          const hoistV = process.env.DEVUP_HOIST_V
            ? Number(process.env.DEVUP_HOIST_V)
            : undefined
          canonicalMap = buildCanonicalMap({
            srcDir,
            tsconfigPath,
            cwd,
            hoistV,
            graph,
          })
          importCanonicalMap(canonicalMap)
          writeFileSync(canonicalMapFile, JSON.stringify(canonicalMap))

          // The base sheet must wait for every file the bundler compiles,
          // INCLUDING the ones only a dynamic `import()` reaches.
          // `computeFileRoutes` stops at static edges (correct for hoisting,
          // where a lazy chunk is its own unit), so using its keys here resolved
          // the wait before any `dynamic()` module had extracted and shipped a
          // sheet missing all of their atoms.
          // Only a build waits for it: `next dev` serves `/css` without
          // waiting (see the CSS loader), so it neither computes it nor the
          // MDX documents below.
          if (!watch)
            expectedBaseFiles = computeCompiledFiles({
              srcDir,
              tsconfigPath,
              cwd,
              graph,
            })

          reportProfile('next.graph', {
            durationMs: elapsedMs(graphStartedAt),
            files: staticGraph.files.length,
            expectedBaseFiles: expectedBaseFiles.length,
          })
        } catch (error) {
          // Pre-pass is best-effort; on failure canonical() is the identity (no
          // merge) and atom hoisting stays off. Say so: the build still works,
          // but its output differs from what the graph would have given.
          console.warn(
            setupWarning(
              'import graph',
              error,
              'Classes are not merged across files only one module imports, and the production stylesheet waits for extraction to go quiet instead of for every compiled file.',
            ),
          )
          reportProfile('next.graph', {
            durationMs: elapsedMs(graphStartedAt),
            failed: true,
          })
          // A map that failed to plan merges nothing, as at the start
          importCanonicalMap(canonicalMap)
        }
      }
      planGraph(preparedGraph)
      const singleCss = requestedSingleCss ?? singleRoute
      // The MDX documents the build compiles. The graph cannot read MDX and
      // the prewarm cannot extract it before its compiler runs, so the
      // coordinator waits for their loaders instead: Turbopack hands each
      // compiled document to the source rule. Added only to a deterministic
      // set, never prewarmed.
      let expectedMdxFiles: string[] = []
      if (expectedBaseFiles.length > 0) {
        try {
          const cwd = process.cwd()
          expectedMdxFiles = collectCompiledMdxFiles({
            cwd,
            srcDir: sourceDir(cwd),
            pageExtensions: config.pageExtensions,
            compiledFiles: expectedBaseFiles,
          })
        } catch (error) {
          console.warn(
            setupWarning(
              'MDX scan',
              error,
              'The production stylesheet does not wait for MDX documents, so classes only they use can be missing from it.',
            ),
          )
        }
      }

      // Number every file the build can extract in path order, so class
      // prefixes do not depend on the order modules reach a loader. Numbers
      // restored above stay; files that appear later get the numbers after
      // them.
      const numberFiles = () => {
        try {
          const cwd = process.cwd()
          const roots = ['src', 'app', 'pages'].map((dir) => resolve(cwd, dir))
          const needles = extractedNeedles(libPackage, importAliases)
          // Older plugin-utils leaves this undefined, so MDX scans its roots.
          let documents: string[] | undefined
          const sources = collectNumberedFiles({
            roots,
            include,
            cwd,
            needles,
            importAliases,
            toId: (path) => relative(cwd, path).replaceAll('\\', '/'),
            onProjectMdxFiles: (files) => {
              documents = files
            },
          })
          seedFileNumbers(
            { seedFileMap: wasm.seedFileMap },
            [
              ...sources,
              // Compiled MDX reaches the loader under the document's own path.
              ...collectNumberedMdxFiles(roots, cwd, needles, documents),
            ].sort(),
          )
        } catch (error) {
          // Best-effort; numbering falls back to arrival order.
          console.warn(
            setupWarning(
              'file numbering',
              error,
              'Stylesheet file numbers follow the order Turbopack compiles files in, so they can differ between builds of the same source.',
            ),
          )
        }
      }
      numberFiles()
      // What the plan read, for the coordinator to tell when it changes
      const structurePlan = (removed: string[]): StructurePlan => {
        const cwd = process.cwd()
        const sources = new Map<string, string>()
        const files = [
          ...(staticGraph?.files ?? []),
          ...['src', 'app', 'pages'].flatMap((dir) =>
            listMdxFiles(resolve(cwd, dir)),
          ),
        ]
        for (const file of files) {
          try {
            sources.set(
              relative(cwd, file).replaceAll('\\', '/'),
              readSource(file),
            )
          } catch {
            // Gone since: the next change plans again
          }
        }
        // `next dev` skips the compiled set at the start; the watcher first
        // asks for it when a file changes, from the graph this plan read
        const graph = staticGraph
        let compiled: Set<string> | undefined
        return {
          canonicalMap,
          sources,
          get compiled() {
            compiled ??= new Set(
              graph
                ? computeCompiledFiles({
                    srcDir: sourceDir(cwd),
                    tsconfigPath: resolve(cwd, 'tsconfig.json'),
                    cwd,
                    graph,
                  })
                : [],
            )
            return compiled
          },
          removed,
        }
      }
      // A class shared by several files takes the next free slot of whichever
      // file extracts it first. `next dev` extracts in Turbopack's request
      // order, so reserve those slots in path order before any loader runs.
      // One-shot builds already extract in path order through the prewarm
      // below.
      const reserve = () =>
        reserveSharedSlots(wasm, {
          libPackage,
          include,
          importAliases,
          cssDir,
          singleCss,
        })
      if (watch) reserve()
      // Turbopack can request a CSS module before it has scheduled every
      // source loader. Waiting for a quiet window is not a
      // compilation-complete signal: a CSS request can itself hold up the next
      // extraction wave. In one-shot builds, extract every source candidate
      // plus accepted external package entries first. The wider set covers
      // template imports, MDX dependencies and package-level globalCss
      // (notably reset-css) that the route graph cannot represent.
      // Loader-time extraction uses the same keys/options and is idempotent. A
      // file that fails to extract is skipped with a warning; the loader
      // reports its error if Next.js compiles it.
      const prewarmedFiles: string[] = []
      const prewarmedOutputs = new Map<string, PrewarmedOutput>()
      if (!watch && staticGraph) {
        const prewarmStartedAt = profileStart()
        let prewarmExtractMs = 0
        let prewarmReadMs = 0
        let prewarmSourceBytes = 0
        const cwd = process.cwd()
        const collectStartedAt =
          prewarmStartedAt === undefined ? undefined : performance.now()
        const prewarmFiles = collectProductionPrewarmFiles({
          cwd,
          graph: staticGraph,
          expectedBaseFiles,
          libPackage,
          include,
        })
        const collectDurationMs = elapsedMs(collectStartedAt)
        const sources = prewarmFiles.map((filename) => {
          const resourcePath = resolve(cwd, filename)
          const readStartedAt =
            prewarmStartedAt === undefined ? undefined : performance.now()
          const code = readSource(resourcePath)
          if (readStartedAt !== undefined) {
            prewarmReadMs += performance.now() - readStartedAt
            prewarmSourceBytes += Buffer.byteLength(code)
          }
          return {
            filename,
            code,
            cssDir: `./${relative(dirname(resourcePath), cssDir).replaceAll(
              '\\',
              '/',
            )}`,
          }
        })
        const extractStartedAt =
          prewarmStartedAt === undefined ? undefined : performance.now()
        const results = extractPrewarmSources(wasm, sources, {
          libPackage,
          singleCss,
          importAliases: importAliases as unknown as Record<
            string,
            string | null
          >,
          sourceMap,
        })
        // Every file the loader is left out for is a graph file, so the
        // prewarm extracts each one: what it gives is checked below. One it
        // fails on is warned about like any other: mentioning nothing the
        // build extracts, it fails only to parse, which Turbopack reports.
        const skipped = new Set(skippedFiles)
        const skippedOutputs: SkippedFileOutput[] = []
        sources.forEach(({ filename, code }, index) => {
          const result = results[index]
          if ('error' in result) {
            // The prewarm covers every source file, including ones no route
            // imports, so a file it cannot extract must not fail the build. It
            // stays out of the prewarm: when Next.js compiles it, its loader
            // extracts it again and fails the build with the same error.
            console.warn(
              setupWarning(
                `prewarm of ${filename}`,
                result.error,
                'The file is skipped; if Next.js compiles it, the build fails with this error.',
              ),
            )
            return
          }
          const output = takeExtractOutput(result.output, false)
          if (skipped.has(filename))
            skippedOutputs.push({ filename, source: code, code: output.code })
          prewarmedOutputs.set(filename, {
            code: output.code,
            cssFile: output.cssFile,
            map: output.map,
            source: code,
            updatedBaseStyle: output.updatedBaseStyle,
            dependencies: output.dependencies,
          })
          prewarmedFiles.push(filename)
        })
        if (extractStartedAt !== undefined) {
          prewarmExtractMs = performance.now() - extractStartedAt
        }
        // Turbopack compiles them as written: one extracting changes would
        // ship without its classes, so the build fails instead.
        assertSkippedFilesUnchanged(skippedOutputs)
        reportProfile('next.prewarm', {
          collectMs: collectDurationMs,
          durationMs: elapsedMs(prewarmStartedAt),
          extractMs:
            prewarmStartedAt === undefined
              ? undefined
              : Number(prewarmExtractMs.toFixed(2)),
          files: prewarmedFiles.length,
          readMs:
            prewarmStartedAt === undefined
              ? undefined
              : Number(prewarmReadMs.toFixed(2)),
          sourceBytes: prewarmSourceBytes,
        })
      }

      // create devup-ui.css file
      const initialCssStartedAt = profileStart()
      const initialCssSerializeStartedAt =
        initialCssStartedAt === undefined ? undefined : performance.now()
      const initialCss = getCss(null, false)
      const initialCssSerializeMs = elapsedMs(initialCssSerializeStartedAt)
      const initialCssWriteStartedAt =
        initialCssStartedAt === undefined ? undefined : performance.now()
      writeFileSync(join(cssDir, 'devup-ui.css'), initialCss)
      reportProfile('next.initialCss', {
        bytes:
          initialCssStartedAt === undefined
            ? undefined
            : Buffer.byteLength(initialCss),
        durationMs: elapsedMs(initialCssStartedAt),
        serializeMs: initialCssSerializeMs,
        writeMs: elapsedMs(initialCssWriteStartedAt),
      })

      return {
        distDir,
        wasm,
        package: libPackage,
        cssDir,
        singleCss,
        sheetFile,
        classMapFile,
        fileMapFile,
        importAliases: importAliases as unknown as Record<
          string,
          string | null
        >,
        coordinatorPortFile,
        canonicalMap,
        expectedBaseFiles: [...expectedBaseFiles, ...expectedMdxFiles],
        prewarmedFiles,
        prewarmedOutputs,
        sourceMap,
        watch,
        versionCss: watch,
        persistInBackground: watch,
        // Next does not reload next.config when devup.json changes, so under
        // `next dev` the coordinator registers the theme again itself.
        theme: watch
          ? { files: themeFiles, reload: () => registerProjectTheme().files }
          : undefined,
        structure:
          watch && staticGraph
            ? {
                root: sourceDir(process.cwd()),
                ignore: [distDir, cssDir],
                stampDir,
                initial: structurePlan([]),
                plan: () =>
                  withSourceCache(() => {
                    // As the restore of a fresh start, which holds no map yet
                    importCanonicalMap({})
                    const removed = removeGoneSources(wasm)
                    planGraph()
                    numberFiles()
                    reserve()
                    return structurePlan(removed)
                  }, new Map()),
                reserve: () => withSourceCache(reserve, new Map()),
                signature: sourceSignature(
                  extractedNeedles(libPackage, importAliases),
                ),
              }
            : undefined,
      }
    }

    // Delete stale port file from previous session so loaders don't connect
    // to a dead coordinator port. The new coordinator writes a fresh port file
    // once it starts listening.
    // A live coordinator owned by another process is left alone (see
    // resolveCoordinatorPortFile).
    removeStalePortFile(coordinatorPortFile)

    const coordinator = startCoordinator({
      distDir,
      coordinatorPortFile,
      // The import graph, the file numbering, the prewarm and the module
      // resolver read the same sources: one cache serves them all
      setup: deferredSetup(() =>
        withSourceCache(setupCoordinator, sourceCache, { snapshot: !watch }),
      ),
      // `next dev` reads them while Next goes on starting up
      prepared: watch ? prefetchSetupSources(sourceCache) : undefined,
      // After the config returns, `next dev` creates its bundler on this
      // thread and `next build` prepares the build and starts Turbopack
      // from it: the setup runs once that is done and the thread waits on
      // the bundler, or at the first loader request
      whenQuiet: true,
    })
    watchSetup(coordinator.ready)

    // Cleanup on exit
    process.on('exit', () => {
      coordinator.close()
    })

    // Every loader call runs in coordinator mode: it reads only the port file
    // and depends on it and the theme files. Next serializes the resolved
    // config into `.next/required-server-files.{js,json}`, which ships with
    // the app, so the rules carry nothing else. Each coordinator writes a
    // port file of its own, so no loader result outlives the session it was
    // made in; `stateKey` re-runs the loaders as well when a setting or the
    // theme they were made under changes. It is made of those inputs alone,
    // not of the state the setup builds from them, so the config does not
    // wait for that setup.
    const stateKey = createHash('sha256')
      .update(
        JSON.stringify([
          productionSetupKey,
          theme,
          sheetFile,
          classMapFile,
          fileMapFile,
          watch,
        ]),
      )
      .digest('hex')
      .slice(0, 16)
    // Relative to the project root the loaders run in: no local path ships.
    const loaderThemeFiles = themeFiles.map((file) =>
      relative(process.cwd(), file).replaceAll('\\', '/'),
    )
    const rules: NonNullable<typeof config.turbopack.rules> = {
      [`./${relative(process.cwd(), cssDir).replaceAll('\\', '/')}/*.css`]: [
        {
          loader: '@devup-ui/next-plugin/css-loader',
          options: {
            coordinatorPortFile,
            themeFiles: loaderThemeFiles,
            watch,
            stateKey,
          },
        },
      ],
      // Must cover every extension the import-graph pre-pass lists AND the
      // webpack rule matches (SOURCE_EXTENSIONS of plugin-utils). Omitting
      // one (e.g. mts) means those files are never extracted: their
      // Box/styled markup hits the runtime stubs ("Cannot run on the
      // runtime") and the coordinator waits on graph members that never
      // POST /extract. It also takes compiled MDX: `@next/mdx` renames its
      // output with `as: '*.tsx'` and Turbopack matches the rules again on
      // `page.mdx.tsx`, so this loader runs after the MDX compiler whichever
      // of `withMDX` and `DevupUI` wraps the other.
      '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}': {
        loaders: [
          {
            loader: '@devup-ui/next-plugin/loader',
            options: {
              coordinatorPortFile,
              themeFiles: loaderThemeFiles,
              stateKey,
              // Only amortize a snapshot over a substantial production graph.
              ...(!sourceMap &&
              preparedGraph &&
              preparedGraph.files.length - skippedFiles.length >= 64
                ? { preload: true }
                : {}),
            },
          },
        ],
        condition:
          skippedFiles.length === 0
            ? { not: { path: excludeRegex } }
            : {
                all: [
                  { not: { path: excludeRegex } },
                  {
                    not: {
                      path: createUnchangedFilesRegex(
                        process.cwd(),
                        skippedFiles,
                      ),
                    },
                  },
                ],
              },
      },
    }
    Object.assign(config.turbopack.rules, rules)
    if (!watch) {
      storeProductionTurboSetup(setupHandoffFile, {
        defaultTheme,
        key: productionSetupKey,
        rules,
      })
    }
    reportProfile('next.setup', {
      cacheHit: false,
      durationMs: elapsedMs(pluginStartedAt),
      pid: process.pid,
      watch,
    })
    return config
  }

  const { webpack } = config
  let productionPrewarmFiles: readonly string[] | undefined
  // A one-route production build gets one stylesheet, unless asked otherwise
  let singleRoute = false
  config.webpack = (config, _options) => {
    const { DevupUIWebpackPlugin } = loadWebpackPlugin()
    // Next's project directory, which it also hands webpack as `context`: the
    // webpack plugin resolves the relative options against it, not the cwd
    const root = _options.dir ?? process.cwd()
    options.cssDir ??= resolve(
      root,
      _options.dev ? (options.distDir ?? 'df') : '.next/cache',
      _options.dev ? `devup-ui_${_options.buildId}` : 'devup-ui',
    )
    if (!_options.dev && productionPrewarmFiles === undefined) {
      const cwd = root
      const srcDir = sourceDir(cwd)
      const tsconfigPath = resolve(cwd, 'tsconfig.json')
      const graph = buildStaticImportGraph(srcDir, tsconfigPath)
      singleRoute =
        options.singleCss === undefined && isSingleRouteApp(srcDir, graph)
      productionPrewarmFiles = collectProductionPrewarmFiles({
        cwd,
        graph,
        expectedBaseFiles: computeCompiledFiles({
          cwd,
          srcDir,
          tsconfigPath,
          graph,
        }),
        libPackage: options.package ?? '@devup-ui/react',
        include: options.include ?? [],
      })
    }
    config.plugins.push(
      new DevupUIWebpackPlugin({
        ...options,
        engine,
        watch: _options.dev,
        productionPrewarmFiles: _options.dev
          ? undefined
          : productionPrewarmFiles,
        ...(!_options.dev && singleRoute ? { singleCss: true } : {}),
        // A layout counts with the routes it wraps (production only)
        ...(_options.dev ? {} : { routeShells: true }),
      }),
    )
    if (typeof webpack === 'function') return webpack(config, _options)
    return config
  }
  return config
}
