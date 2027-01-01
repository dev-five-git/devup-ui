import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'

import {
  beginBuild,
  collectNumberedFiles,
  createChunkMarkers,
  createCompatTypes,
  createModuleResolver,
  createNodeModulesExcludeRegex,
  createStateWriter,
  createThemeInterfaceArgs,
  type CustomShorthands,
  type DevupCompiler,
  type DevupUIBasePluginOptions,
  extractedNeedles,
  getBuildOwnership,
  getFileNumByFilename,
  type ImportAliases,
  loadCompiler,
  loadDevupConfig,
  loadDevupConfigSync,
  mergeImportAliases,
  normalizeShorthands,
  normalizeStylexOptions,
  readJsxImportSource,
  type ReservationInventory,
  resolveDevupFile,
  resolveProjectPath,
  seedFileNumbers,
  setupWarning,
  SOURCE_FILE_REGEX,
  type SourceCache,
  tailwindCssFiles,
  touchEngine,
  viteImportConditions,
  withSourceCache,
  withTailwindCss,
} from '@devup-ui/plugin-utils'
import type {
  EnvironmentModuleNode,
  ModuleNode,
  Plugin,
  PluginOption,
  ResolvedConfig,
  UserConfig,
  ViteDevServer,
} from 'vite'

import { assetNames, hashSheetAssetNames } from './asset-names'
import {
  type BuildTransformKey,
  createBuildTransforms,
} from './build-transforms'
import { createCompiledDependencies } from './compiled-dependencies'
import { cssTargetKey, finishCss, requireFromVite } from './css-target'
import { dropEmptySheets } from './empty-sheets'
import { createEnvironmentSheets } from './environment-sheets'
import {
  HMR_APPLIED,
  HMR_APPLY_TIMEOUT,
  HMR_CLIENT_ID,
  HMR_HELLO,
  HMR_STRUCTURE,
  HMR_STRUCTURE_DONE,
  hmrClientSource,
  hmrFooter,
} from './hmr-client'
import { createViteReservation } from './reservation'
import { createServerWatch } from './server-watch'
import { planStructureUpdate, type ServedModule } from './structure-update'

/**
 * CSS entry files emitted by devup-ui: `devup-ui.css`, `devup-ui-3.css`, ...
 *
 * Anchored at BOTH ends and matched against a bare file name. Without `^` it
 * also accepts an app's own `vendor-devup-ui.css`, which `generateBundle` would
 * then overwrite with the devup sheet.
 */
const DEVUP_CSS_FILE_RE = /^devup-ui(-\d+)?\.css$/

/**
 * MDX documents, extracted by a `post` transform: the extractor reads what an
 * MDX plugin such as `@mdx-js/rollup` compiled them to, never raw MDX
 */
const MDX_FILE_RE = /\.mdx$/i

/**
 * Hook filters: the bundler skips a hook for every module id they reject
 * without calling into JavaScript. A bundler without them calls every hook,
 * which checks the id again itself. Ids may carry a query.
 */
const SOURCE_ID_FILTER = /\.(?:[mc]?[jt]s|[jt]sx)(?:\?.*)?$/i
const MDX_ID_FILTER = /\.mdx(?:\?.*)?$/i
const DEVUP_CSS_ID_FILTER = /devup-ui(?:-\d+)?\.css(?:\?.*)?$/

type TransformContext = ThisParameterType<
  Extract<NonNullable<Plugin['transform']>, (...args: never[]) => unknown>
>

const SOURCE_DIR_CANDIDATES = ['src', 'app']

type SourceInput = { readonly code: string }
type ExtractionCapture = {
  readonly session: ExtractionSession
  readonly file: string
  readonly input: SourceInput
  readonly ownership: number
  readonly reservation: number
  readonly config: number
}
type ExtractionFlight = {
  readonly capture: ExtractionCapture
  readonly result: { readonly code: string; readonly map: string | undefined }
  readonly dependencies: readonly string[]
  /** What the dev server serves of the module */
  readonly module: ServedModule
  readonly ready: Promise<void>
}
type ExtractionSession = {
  ready: boolean
  readonly flights: Map<string, ExtractionFlight>
}
/** An extraction the dev server made, kept once its sheets are written */
/** A module a restart changed: its id, what the page ran, what it runs now */
type ChangedModule = [id: string, before: ServedModule, after: ServedModule]
type ServedFlight = [
  id: string,
  capture: ExtractionCapture,
  result: ExtractionFlight['result'],
  dependencies: readonly string[],
  module: ServedModule,
]
function createExtractionSession(): ExtractionSession {
  return { ready: false, flights: new Map() }
}

/**
 * Source roots to scan, or an empty list when none of the conventional layouts
 * are present. Scanning the project root instead would sweep in config files
 * and other never-transformed modules, so callers skip the scan entirely rather
 * than guess.
 */
function resolveSourceDirs(root: string): string[] {
  return SOURCE_DIR_CANDIDATES.map((dir) => resolve(root, dir)).filter((dir) =>
    existsSync(dir),
  )
}

/**
 * Names each devup CSS module after its own file, so every module is emitted
 * once and shared by all of its importers.
 */
function getDevupCssChunkName(id: string): string | undefined {
  const fileName = basename(id).split('?')[0]
  return DEVUP_CSS_FILE_RE.test(fileName) ? fileName : undefined
}

/**
 * Subset of the plugin context Vite binds to the `config` hook. Vite >= 6.1
 * exposes `meta.viteVersion`; a Rolldown-powered Vite also exposes
 * `meta.rolldownVersion`.
 */
interface ConfigHookMeta {
  viteVersion?: string
  rolldownVersion?: string
}

interface ViteOutputWithMetadata {
  type?: string
  fileName?: string
  viteMetadata?: {
    importedCss?: Set<string>
  }
}

type ForwardableBundle = Record<string, ViteOutputWithMetadata>

/**
 * Name a CSS file is parked under while @vitejs/plugin-rsc forwards it, chosen
 * so that nothing treats it as a stylesheet and it cannot meet a real output.
 */
function getForwardStandInName(file: string): string {
  return `${file}.devup-forwarded`
}

/**
 * @vitejs/plugin-rsc copies every CSS file its server bundle references into
 * the client output with `emitFile`. For a file the client already emitted that
 * is a FILE_NAME_CONFLICT, and the copy replaces the client's own, dropping the
 * names its build manifest is keyed by. The same plugin reads the server
 * bundle's `importedCss` to learn which CSS each server page depends on, so
 * that metadata has to stay whole.
 *
 * It takes what it forwards from `bundle[file]`. For each file the client
 * already owns, the server bundle gets a stand-in copy under another name: the
 * forward lands on a throwaway file and the real one is emitted once.
 *
 * Returns the undo that puts the originals back and drops the stand-ins.
 */
function parkForwardedCss(
  clientBundle: ForwardableBundle,
  serverBundle: ForwardableBundle,
): (outputBundle: ForwardableBundle) => void {
  const files = new Set<string>()
  for (const output of Object.values(serverBundle)) {
    for (const file of output.viteMetadata?.importedCss ?? []) {
      if (file in clientBundle && serverBundle[file]?.type === 'asset') {
        files.add(file)
      }
    }
  }
  for (const file of files) {
    serverBundle[file].fileName = getForwardStandInName(file)
  }
  return (outputBundle) => {
    for (const file of files) {
      serverBundle[file].fileName = file
      delete outputBundle[getForwardStandInName(file)]
    }
  }
}

interface RscPluginApi {
  manager?: { bundles?: Record<string, ForwardableBundle> }
}

/**
 * The server bundles @vitejs/plugin-rsc itself tracks (and later reads to
 * forward CSS). Bundle objects handed to a plugin are per-plugin views, and
 * only the ones plugin-rsc holds reflect an edit it will see.
 */
function getRscServerBundles(config: ResolvedConfig | undefined) {
  const rsc = config?.plugins.find((plugin) => plugin.name === 'rsc:minimal')
  const bundles = (rsc?.api as RscPluginApi | undefined)?.manager?.bundles
  return Object.entries(bundles ?? {})
    .filter(([name]) => name !== 'client')
    .map(([, bundle]) => bundle)
}

/**
 * Vite merges a plugin's `config()` result over the user's, replacing function
 * values outright, so returning a bare `manualChunks` silently drops one the
 * app already had. Rolldown's `codeSplitting.groups` needs no equivalent —
 * arrays are concatenated, not replaced.
 */
function getUserManualChunks(userConfig: UserConfig | undefined) {
  const output = userConfig?.build?.rollupOptions?.output
  const first = Array.isArray(output) ? output[0] : output
  return typeof first?.manualChunks === 'function'
    ? first.manualChunks
    : undefined
}

/**
 * Build options that merge devup-ui CSS modules into shared chunks.
 *
 * Rollup only understands `output.manualChunks`. Rolldown (Vite 8) removed the
 * object form and *silently ignores* the function form as soon as anything sets
 * `output.codeSplitting` — which framework plugins do per environment (vinext
 * sets it for its client and rsc environments, so only its ssr environment
 * still honors `manualChunks`). The shared CSS then gets copied into every
 * route chunk instead of being emitted once.
 *
 * `output.codeSplitting.groups` is Rolldown's replacement, and merges with the
 * groups a framework plugin already registered.
 *
 * @see https://vite.dev/guide/migration.html#removed-object-form-build-rollupoptions-output-manualchunks-and-deprecate-function-form-one
 * @see https://rolldown.rs/in-depth/manual-code-splitting
 */
function createCssChunkBuildOptions(
  meta: ConfigHookMeta | undefined,
  userConfig?: UserConfig,
): UserConfig['build'] {
  if (!meta?.rolldownVersion) {
    const userManualChunks = getUserManualChunks(userConfig)
    return {
      rollupOptions: {
        output: {
          manualChunks(id, ...rest) {
            return getDevupCssChunkName(id) ?? userManualChunks?.(id, ...rest)
          },
        },
      },
    }
  }
  const output = {
    codeSplitting: {
      groups: [
        {
          debugName: 'devup-ui-css',
          name: (id: string) => getDevupCssChunkName(id) ?? null,
          // Opt out of any framework-level `minSize` / `minShareCount`
          // fallback, which would otherwise fold these small CSS chunks back
          // into every route chunk that imports them.
          minSize: 0,
          minShareCount: 1,
        },
      ],
    },
  }
  // Vite 8 renamed `build.rollupOptions` to `build.rolldownOptions`. Older
  // Rolldown-powered builds (rolldown-vite on Vite 7) keep the old name, and
  // supplying both would make Vite drop one of them.
  return Number.parseInt(meta.viteVersion ?? '', 10) >= 8
    ? { rolldownOptions: { output } }
    : { rollupOptions: { output } }
}

export interface DevupUIPluginOptions extends Pick<
  DevupUIBasePluginOptions,
  'engine' | 'licenseBanner' | 'stylex'
> {
  package: string
  cssDir: string
  devupFile: string
  distDir: string
  extractCss: boolean
  debug: boolean
  include: string[]
  singleCss: boolean
  prefix?: string
  shorthands?: CustomShorthands
  /**
   * Hoist canonical buckets reached by at least this many module boundaries.
   * Defaults to 2; 0 disables. Frozen for this build; ignored in singleCss mode.
   */
  atomHoist?: number
  /**
   * Import aliases for redirecting imports from other CSS-in-JS libraries
   * Merged with defaults: @emotion/styled, styled-components, @vanilla-extract/css
   * Set to `false` to disable specific aliases
   */
  importAliases?: ImportAliases
}

async function writeDataFiles(
  compiler: DevupCompiler,
  options: Omit<DevupUIPluginOptions, 'extractCss' | 'debug' | 'include'>,
  inputs: Set<string>,
  publishTailwind: (files: string[]) => void,
  watching: boolean,
  registerTheme: (theme: object) => void,
): Promise<unknown> {
  let themeError: unknown
  // The theme changes what a source extracts to
  touchEngine(compiler)
  try {
    const config = await loadDevupConfig(options.devupFile, inputs)
    const theme = config.theme ?? {}

    registerTheme(withTailwindCss(theme, config))
    publishTailwind(tailwindCssFiles(config))
    // Written even when empty, so tokens removed from the theme leave no
    // stale declarations behind.
    await writeFile(
      join(options.distDir, 'theme.d.ts'),
      compiler.getThemeInterface(...createThemeInterfaceArgs(options.package)),
      'utf-8',
    )
  } catch (error) {
    // A one-shot build fails on a theme it cannot load or register: an empty
    // theme would ship unstyled output. A watcher keeps running, since
    // devup.json may be mid-edit, and reports the error until it is fixed.
    if (!watching) throw error
    console.error(error)
    registerTheme({})
    themeError = error
  }
  // Sequential: writing into cssDir concurrently with its own mkdir loses the
  // race on a cold start (no `df/`) and fails the build with ENOENT.
  if (!existsSync(options.cssDir)) {
    await mkdir(options.cssDir, { recursive: true })
  }
  if (!options.singleCss) {
    await writeFile(
      join(options.cssDir, 'devup-ui.css'),
      compiler.getCss(null, false),
    )
  }
  return themeError
}

/**
 * The dev server's answer to a devup.json update: a reload, or the error
 * overlay when the theme failed, since a reload would hide it.
 */
function themeUpdate(themeError: unknown) {
  if (themeError === undefined) return { type: 'full-reload' as const }
  const error =
    themeError instanceof Error ? themeError : new Error(String(themeError))
  return {
    type: 'error' as const,
    err: {
      message: error.message,
      stack: error.stack ?? '',
      plugin: 'devup-ui',
    },
  }
}

export function DevupUI({
  package: libPackage = '@devup-ui/react',
  devupFile: devupFileOption,
  distDir: distDirOption = 'df',
  cssDir: cssDirOption,
  extractCss = true,
  debug = false,
  include = [],
  singleCss = false,
  prefix,
  licenseBanner = true,
  shorthands,
  stylex,
  engine,
  atomHoist = 2,
  importAliases: userImportAliases,
}: Partial<DevupUIPluginOptions> = {}): PluginOption {
  const normalizedShorthands = normalizeShorthands(shorthands ?? {})
  const styleResolution = normalizeStylexOptions(stylex)
  const excludeRegex = createNodeModulesExcludeRegex(include)
  const compiler = loadCompiler(engine)
  // A build starts from its own options: whatever an earlier build in this
  // process left in the engine (prefix, hoisting, routes, buckets, numbers,
  // styles) is gone unless another build is still running.
  const ownsEngine = getBuildOwnership().running === 0
  let endBuild: (() => void) | undefined = beginBuild(compiler)
  // A reset takes every slot out of the engine
  touchEngine(compiler)
  let closing = false
  let ownedWork = 0
  let drained: PromiseWithResolvers<void> | undefined
  function releaseBuild() {
    endBuild?.()
    endBuild = undefined
  }
  /**
   * Run `work` inside the build's ownership. Once a dev server closes, late
   * work is dropped, except work that `starts` the next session: a config
   * resolving again (Astro syncs content with a dev server, then builds with
   * the same plugin) must run, or `isServe` would stay set and every later
   * transform of the build would be dropped too.
   */
  function own<This, Args extends unknown[], T>(
    work: (this: This, ...args: Args) => Promise<T>,
    starts = false,
  ) {
    return async function (this: This, ...args: Args): Promise<T | undefined> {
      if (closing && isServe && !starts) return
      if (!endBuild) {
        endBuild = beginBuild({})
        closing = false
        drained = undefined
      }
      ownedWork++
      try {
        return await work.apply(this, args)
      } finally {
        ownedWork--
        if (closing && ownedWork === 0) {
          releaseBuild()
          drained?.resolve()
        }
      }
    }
  }
  function configureEngine() {
    touchEngine(compiler)
    compiler.registerShorthands(normalizedShorthands)
    compiler.setStylexStyleResolution(styleResolution)
    compiler.setDebug(debug)
    compiler.setPrefix(prefix ?? null)
    compiler.setLicenseBanner(licenseBanner)
  }
  if (ownsEngine) configureEngine()
  /** The theme the engine holds, which an engine reset drops */
  let registeredTheme: object = {}
  function registerTheme(theme: object) {
    registeredTheme = theme
    compiler.registerTheme(theme)
  }
  /**
   * The default theme of the project at `root`. Vite asks for it before it
   * resolves the config, when nothing has registered the theme yet. One that
   * cannot be loaded is left to `configResolved`, which reports it.
   */
  function loadDefaultTheme(root = process.cwd()): string | undefined {
    try {
      const file = resolveDevupFile(resolve(root), devupFileOption)
      const { theme = {} } = loadDevupConfigSync(file)
      touchEngine(compiler)
      registerTheme(theme)
    } catch {
      return
    }
    return compiler.getDefaultTheme()
  }
  /** The project root and source directories the config resolved */
  let projectRoot = process.cwd()
  /**
   * Number every file the build can extract in path order: the sorted paths
   * of every file (source and included packages), not arrival order. Files
   * numbered before keep their numbers, so a later pass in the dev server
   * only numbers new files after the existing ones.
   */
  function numberFiles() {
    try {
      touchEngine(compiler)
      seedFileNumbers(
        compiler,
        reading(() =>
          collectNumberedFiles({
            roots: resolveSourceDirs(projectRoot),
            include,
            cwd: projectRoot,
            needles: extractedNeedles(libPackage, importAliases),
            importAliases,
          }),
        ),
      )
    } catch (error) {
      // Best-effort; on failure numbering falls back to arrival order.
      console.warn(
        setupWarning(
          'Vite file numbering',
          error,
          'Stylesheet file numbers follow the order Vite transforms files in, so they can differ between builds of the same source.',
        ),
      )
    }
  }
  /** The dev server, whose modules a reset of the engine extracts again */
  let devServer: ViteDevServer | undefined
  /**
   * What each environment of the dev server served of each module id it
   * extracted, by environment name. Cleared when the page loads again.
   */
  const served = new Map<string, Map<string, ServedModule>>()
  /**
   * The pages connected to the client environment, and the ones of them that
   * tell which modules they evaluated; `undefined` for a dev server whose
   * client environment cannot tell
   */
  let hmr:
    | {
        readonly connected: Set<unknown>
        readonly ready: Set<unknown>
        /** What waits for each page to apply updates, or to leave */
        readonly waits: Set<(page: unknown) => void>
      }
    | undefined
  /** The version of what each module served to the page extracted to */
  const versions = new Map<string, readonly [output: string, version: number]>()
  let lastVersion = 0
  /**
   * The files the dev session plans from changed: start the engine again as
   * a fresh start of the same sources does (reset, settings, theme, file
   * numbers; the reservation then installs the plan and reserves every
   * file). Once it settles, `restructured` extracts the modules again. Only
   * the dev server's sole build resets the engine: every module it serves
   * is transformed on request.
   */
  function restructure() {
    const server = devServer
    if (!server || closing || getBuildOwnership().running !== 1) return
    compiler.resetBuildState()
    touchEngine(compiler)
    configureEngine()
    compiler.registerTheme(registeredTheme)
    numberFiles()
    // No extraction made before the reset is served again
    const watched = watcherSession === extractionSession
    const session = rotateExtractionSession()
    session.ready = true
    // The dev server keeps watching in the session it started
    if (watched) watcherSession = session
    return (inventory: ReservationInventory) => restructured(server, inventory)
  }
  /**
   * The engine started again and its reservation settled: extract again
   * every module the page holds, as a fresh start that loaded them would.
   * When each extracts to what the page already runs, the page keeps
   * running, its state kept: only the sheets that changed are written
   * again, which updates them in place (a sheet loads once the engine
   * settled, so the page never holds one from in between). The dev server itself updates the modules whose
   * files changed. Otherwise every module is transformed again on request,
   * and the page loads again.
   */
  async function restructured(
    server: ViteDevServer,
    inventory: ReservationInventory,
  ) {
    const sheets = new Set(['devup-ui.css', ...writtenCss.keys()])
    const flights: ServedFlight[] = []
    let changed: ChangedModule[] | undefined
    try {
      changed = extractServed(server, inventory, flights, sheets)
    } catch {
      // The transform that extracts the module again reports the error
      changed = undefined
    }
    const nodes = changed?.length ? updatable(server, changed) : undefined
    // While the page updates, the sheets it holds stay as they are, so no
    // element shows a class they no longer hold: every sheet gets a new
    // revision at once (a module the page loads again imports the sheet as
    // it is now), written to the disk once the page applied the updates
    if (changed && nodes) hold()
    const written = Promise.all(
      [...new Set([...sheets, ...loadedCss.keys()])].map((fileName) => {
        const css = compiler.getCss(getFileNumByFilename(fileName), false)
        // Written even when the disk holds it: the page holds another
        if (loadedCss.has(fileName) && loadedCss.get(fileName) !== css)
          writtenCss.delete(fileName)
        return writeCssFile(fileName, css)
      }),
    )
    if (changed && nodes) {
      for (const flight of flights) startFlight(...flight, written)
      update(server, changed, nodes)
        .then(release)
        .catch((error: unknown) => {
          console.error(error)
          reload(server)
        })
      return
    }
    // The transforms of the page take what was extracted here
    for (const flight of flights)
      // A transform that takes it reports a failed write
      startFlight(...flight, written).ready.catch(() => {})
    let kept = !!changed && !changed.length
    try {
      await written
    } catch (error) {
      // The page holds sheets the dev server could not update
      console.error(error)
      kept = false
    }
    if (!kept) reload(server)
  }
  /**
   * Extract again what the client environment served, as `restructured`
   * does, adding each extraction to `flights` and the sheets it changed to
   * `sheets`. Returns the modules that extract to something else than what
   * the page runs, or `undefined` when what the page holds is not known.
   */
  function extractServed(
    server: ViteDevServer,
    inventory: ReservationInventory,
    flights: ServedFlight[],
    sheets: Set<string>,
  ): ChangedModule[] | undefined {
    const client = server.environments?.client
    // A server environment runs modules no client update reaches
    if (
      !client ||
      [...served].some(([name, modules]) => name !== 'client' && modules.size)
    )
      return
    const modules = served.get('client') ?? new Map<string, ServedModule>()
    const plan = planStructureUpdate(modules, inventory, existsSync)
    if (!plan) return
    const changed: ChangedModule[] = []
    for (const [id, module] of plan) {
      const output = extractSource(id, module.input, 'client')
      if (output.cssFile) sheets.add(basename(output.cssFile))
      const file = resolve(id.split('?')[0])
      const input = { code: module.input }
      latestInputs.set(file, input)
      // Kept while current, as an extraction of the transform is
      const capture: ExtractionCapture = {
        session: extractionSession,
        file,
        input,
        ownership: getBuildOwnership().generation,
        reservation: reservation.revision,
        config: configState.generation,
      }
      compiledDependencies.update('client', id, output.dependencies)
      flights.push([
        id,
        capture,
        { code: output.served, map: output.map },
        output.dependencies,
        output.module,
      ])
      if (output.code !== module.output)
        changed.push([id, module, output.module])
    }
    // A deleted module is gone
    for (const [id, { file }] of modules)
      if (!existsSync(file)) modules.delete(id)
    return changed
  }
  /**
   * Have every page run the modules a restart `changed` again, through the
   * dev server's updates, when every page tells which modules it evaluated
   * and the dev server can update each module. Returns whether it did. A
   * page that still loads a changed module, or does not run what the updates
   * send, loads again (`installHmrClient`).
   */
  function updatable(
    server: ViteDevServer,
    changed: ChangedModule[],
  ): EnvironmentModuleNode[] | undefined {
    const client = server.environments.client
    if (!hmr || [...hmr.connected].some((page) => !hmr?.ready.has(page))) return
    const nodes: EnvironmentModuleNode[] = []
    for (const [id, before] of changed) {
      const node = client.moduleGraph.getModuleById(id)
      // A module served before the pages could tell what they run
      if (!node?.file || before.version === undefined) return
      nodes.push(node)
    }
    return nodes
  }
  /**
   * Update the `changed` modules (their module `nodes`) on every page.
   * Resolves once every page that tells what it runs applied the updates,
   * left, or took too long.
   */
  function update(
    server: ViteDevServer,
    changed: ChangedModule[],
    nodes: readonly EnvironmentModuleNode[],
  ): Promise<void> {
    const client = server.environments.client
    const pages = hmr!
    const waiting = new Set(pages.ready)
    const applied = Promise.withResolvers<void>()
    const timer = setTimeout(applied.resolve, HMR_APPLY_TIMEOUT)
    const wait = (page: unknown) => {
      waiting.delete(page)
      if (waiting.size) return
      clearTimeout(timer)
      applied.resolve()
    }
    pages.waits.add(wait)
    const data = {
      modules: changed.map(
        ([id, , after]) => [id, after.version ?? 0] as const,
      ),
    }
    client.hot.send({ type: 'custom', event: HMR_STRUCTURE, data })
    for (const node of nodes) void client.reloadModule(node)
    client.hot.send({ type: 'custom', event: HMR_STRUCTURE_DONE, data })
    if (!waiting.size) wait(undefined)
    return applied.promise.finally(() => pages.waits.delete(wait))
  }
  /** Have the page load again, every module transformed again on request */
  function reload(server: ViteDevServer) {
    const environments = Object.values(server.environments ?? {})
    for (const { moduleGraph } of environments) moduleGraph.invalidateAll()
    if (!environments.length) server.moduleGraph.invalidateAll()
    served.clear()
    server.ws.send({ type: 'full-reload' })
  }
  // The relative options and the tsconfig belong to the project root, which
  // is known once the config resolves; until then the working directory
  let distDir = distDirOption
  let cssDir = cssDirOption ?? resolve(distDirOption, 'devup-ui')
  let devupFile = devupFileOption ?? 'devup.json'
  let importAliases = mergeImportAliases(
    userImportAliases,
    readJsxImportSource(),
  )
  function locate(root: string) {
    distDir = resolveProjectPath(root, distDirOption)
    cssDir =
      cssDirOption === undefined
        ? resolve(root, distDirOption, 'devup-ui')
        : resolveProjectPath(root, cssDirOption)
    devupFile = resolveDevupFile(root, devupFileOption)
    importAliases = mergeImportAliases(
      userImportAliases,
      readJsxImportSource(root),
    )
  }
  const reservation = createViteReservation(compiler, {
    package: libPackage,
    include,
    get importAliases() {
      return importAliases
    },
    singleCss,
    atomHoist,
    get cssDir() {
      return cssDir
    },
    get distDir() {
      return distDir
    },
    relevant: (file) =>
      isConfigFile(file) ||
      isTailwindFile(file) ||
      compiledDependencies.hasSupplier(file),
    reading,
    restructure,
  })
  const cssMap = new Map()
  const environmentSheets = createEnvironmentSheets((fileNum) =>
    compiler.getCss(fileNum, false),
  )
  const compiledDependencies = createCompiledDependencies()
  const markers = createChunkMarkers()
  /** Whether this is a one-shot production build, which drops unread markers */
  let dropsMarkers = false
  let stopWatching: (() => void) | undefined
  let watcherSession: ExtractionSession | undefined
  let watchConfigInputs: (() => void) | undefined
  let resolvedConfig: ResolvedConfig | undefined
  // Set by the client `generateBundle`, run by the late hook of the sibling
  // plugin once @vitejs/plugin-rsc has forwarded.
  let restoreForwardedCss:
    ((outputBundle: ForwardableBundle) => void) | undefined
  let isServe = false
  let isRolldown = false
  // The dev server watches cssDir, so every write is an update signal. A
  // module transformed again writes its sheet again, and the reload that
  // signal causes transforms it once more: signal only a changed sheet.
  const writtenCss = new Map<string, string>()
  /** What the dev server last served of each sheet */
  const loadedCss = new Map<string, string>()
  const sheetRevisions = new Map<string, number>()
  const stateWriter = createStateWriter(async (path, content, encoding) => {
    await writeFile(path, content, encoding)
    await updateSheet(basename(path))
  })
  /** Whether `file` is a sheet this plugin writes */
  function isSheet(file: string) {
    const fileName = basename(file)
    return (
      DEVUP_CSS_FILE_RE.test(fileName) &&
      resolve(file) === resolve(cssDir, fileName)
    )
  }
  /**
   * Update every module of the sheet `fileName` the page may hold, once the
   * sheet is written, as the dev server does for a changed file. Its watcher
   * reports the write as well, but drops a change of a file that follows
   * another within 50 ms (chokidar's throttle), which would leave the page
   * with an older sheet. A module of the sheet no module imports any more
   * is updated too: the page may still run one, as it may run a module from
   * an extraction other than the one the dev server's module graph holds.
   */
  async function updateSheet(fileName: string) {
    const server = devServer
    if (!server) return
    const file = resolve(cssDir, fileName).replaceAll('\\', '/')
    // Vite 5 has one module graph, which the page loads from
    if (!server.environments) {
      for (const module of server.moduleGraph.getModulesByFile(file) ?? [])
        await server.reloadModule(module)
      return
    }
    // Server environments only reference sheets by URL
    const client = server.environments.client
    if (!client) return
    for (const module of client.moduleGraph.getModulesByFile(file) ?? [])
      await client.reloadModule(module)
  }
  // The files the project's Tailwind CSS is read from, which change what a
  // Tailwind class compiles to
  let tailwindFiles: string[] = []
  let configFiles = new Set([resolve(devupFile)])
  let activeConfigFiles = configFiles
  let activeTailwindFiles: string[] = []
  const configState = { generation: 0, refreshing: 0 }
  let extractionSession = createExtractionSession()
  const latestInputs = new Map<string, SourceInput>()
  // One-shot builds only: in watch mode or on the dev server a file can
  // change what another extracts to while its own code stays the same.
  const buildTransforms = createBuildTransforms<ExtractionFlight['result']>()
  let reusesBuildTransforms = false
  // One-shot builds only, like the transforms: the sources the numbering, the
  // reservation and the transforms read, each read from disk once
  let buildSources: SourceCache | undefined
  function startBuildTransforms(config: ResolvedConfig | undefined) {
    buildTransforms.clear()
    reusesBuildTransforms = !isServe && !config?.build?.watch
    buildSources = reusesBuildTransforms ? new Map() : undefined
  }
  /** Run `scan`, reading through the build's source cache if it has one */
  function reading<T>(scan: () => T): T {
    return buildSources ? withSourceCache(scan, buildSources) : scan()
  }
  /** Report the files a transform of `id` read, in the active environment. */
  function reportDependencies(
    context: TransformContext,
    id: string,
    dependencies: readonly string[],
  ) {
    compiledDependencies.update(
      context.environment?.name ?? 'client',
      id,
      dependencies,
    )
    for (const dependency of dependencies) context.addWatchFile(dependency)
  }
  /** The build transform of `id` an earlier environment finished, if any. */
  function reusedBuildTransform(id: string, key: BuildTransformKey) {
    return reusesBuildTransforms ? buildTransforms.get(id, key) : undefined
  }
  function rotateExtractionSession() {
    latestInputs.clear()
    return (extractionSession = createExtractionSession())
  }
  function currentCapture(capture: ExtractionCapture) {
    const ownership = getBuildOwnership()
    return (
      isServe &&
      !!endBuild &&
      !closing &&
      capture.session === extractionSession &&
      extractionSession.ready &&
      latestInputs.get(capture.file) === capture.input &&
      ownership.running === 1 &&
      ownership.generation === capture.ownership &&
      configState.refreshing === 0 &&
      configState.generation === capture.config &&
      reservation.revision === capture.reservation &&
      reservation.prepared === capture.reservation
    )
  }
  let refreshTail = Promise.resolve()
  const isConfigFile = (file: string) =>
    configFiles.has(resolve(file)) || activeConfigFiles.has(resolve(file))
  async function refreshConfig(watching: boolean): Promise<unknown> {
    configState.generation++
    configState.refreshing++
    const previous = refreshTail
    const completed = Promise.withResolvers<void>()
    refreshTail = completed.promise
    const inputs = new Set([resolve(devupFile)])
    try {
      await previous
      activeConfigFiles = inputs
      const themeError = await writeDataFiles(
        compiler,
        {
          package: libPackage,
          cssDir,
          devupFile,
          distDir,
          singleCss,
        },
        inputs,
        (files) => {
          activeTailwindFiles = files
          watchConfigInputs?.()
        },
        watching,
        registerTheme,
      )
      if (singleCss)
        await writeCssFile('devup-ui.css', compiler.getCss(null, false))
      return themeError
    } finally {
      configFiles = inputs
      tailwindFiles = activeTailwindFiles
      activeTailwindFiles = []
      configState.refreshing--
      configState.generation++
      reservation.invalidate()
      completed.resolve()
      watchConfigInputs?.()
    }
  }
  const isTailwindFile = (file: string) =>
    [...tailwindFiles, ...activeTailwindFiles].some(
      (tailwindFile) => resolve(tailwindFile) === resolve(file),
    )
  /** What the sheet of the first devup-ui CSS file among `names` is named by. */
  function getFinishedSheet(names: readonly string[]): string | undefined {
    const cssName = names
      .map(getDevupCssChunkName)
      .find((name) => name !== undefined)
    return cssName === undefined
      ? undefined
      : compiler.getCss(getFileNumByFilename(cssName), false) +
          cssTargetKey(resolvedConfig)
  }
  function writeCssFile(fileName: string, css: string): Promise<void> {
    if (writtenCss.get(fileName) === css) return Promise.resolve()
    writtenCss.set(fileName, css)
    sheetRevisions.set(fileName, (sheetRevisions.get(fileName) ?? 0) + 1)
    const write = () => stateWriter.write(join(cssDir, fileName), css, 'utf-8')
    // Served under the new revision now, written once the hold ends
    if (held) {
      held.set(fileName, write)
      return Promise.resolve()
    }
    return write()
  }
  /** The disk writes of the sheets held while pages update, by sheet */
  let held: Map<string, () => Promise<void>> | undefined
  let holds = 0
  /** Write no sheet to the disk until as many `release`s */
  function hold() {
    holds++
    held ??= new Map()
  }
  /** End a `hold`; the last one writes the latest of each held sheet */
  async function release() {
    if (--holds) return
    const writes = [...held!.values()]
    held = undefined
    await Promise.all(writes.map((write) => write()))
  }
  /** Extract the module `id` the transform hook accepted */
  async function extractModule(
    this: TransformContext,
    code: string,
    id: string,
  ) {
    const session = extractionSession
    if (!extractCss) return

    const fileName = id.split('?')[0]
    if (excludeRegex.test(fileName)) {
      return
    }
    await reservation.reserve()

    const key: BuildTransformKey = {
      code,
      config: configState.generation,
      reservation: reservation.revision,
    }
    const reused = reusedBuildTransform(id, key)
    if (reused) {
      reportDependencies(this, id, reused.dependencies)
      return reused.result
    }

    const file = resolve(fileName)
    let input = latestInputs.get(file)
    if (isServe && input?.code !== code) {
      input = { code }
      latestInputs.set(file, input)
    }
    const capture = input && {
      session,
      file,
      input,
      ownership: getBuildOwnership().generation,
      reservation: reservation.revision,
      config: configState.generation,
    }
    const eligible = capture && currentCapture(capture)
    const cached = eligible ? session.flights.get(id) : undefined
    if (cached && currentCapture(cached.capture)) {
      reportDependencies(this, id, cached.dependencies)
      serve(this.environment?.name ?? 'client', id, cached.module)
      await cached.ready
      return cached.result
    }

    const {
      css = '',
      map,
      cssFile,
      updatedBaseStyle,
      dependencies = [],
      module,
      served: servedCode,
    } = extractSource(id, code, this.environment?.name ?? 'client')
    reportDependencies(this, id, dependencies)
    const promises: Promise<void>[] = []

    if (updatedBaseStyle) {
      // update base style
      promises.push(writeCssFile('devup-ui.css', compiler.getCss(null, false)))
    }

    if (cssFile) {
      const fileNum = getFileNumByFilename(cssFile)
      const prevCss = cssMap.get(fileNum)
      if (prevCss && prevCss.length < css.length) cssMap.set(fileNum, css)
      // `css` is only set when this transform added styles to the sheet.
      if (css) promises.push(writeCssFile(basename(cssFile), css))
    }
    const result = { code: servedCode, map }
    if (!eligible) {
      await Promise.all(promises)
      // Kept only once its sheets are written, so a failed write is not reused
      if (reusesBuildTransforms)
        buildTransforms.set(id, key, { result, dependencies })
      return result
    }
    await startFlight(
      id,
      capture,
      result,
      dependencies,
      module,
      Promise.all(promises),
    ).ready
    return result
  }
  /**
   * Keep the extraction `result` of `id` for the transforms of the same code
   * in the same session, from the time its sheets are written (`written`)
   * until the session moves on.
   */
  function startFlight(
    id: string,
    capture: ExtractionCapture,
    result: ExtractionFlight['result'],
    dependencies: readonly string[],
    module: ServedModule,
    written: Promise<unknown>,
  ): ExtractionFlight {
    const { session } = capture
    const flight: ExtractionFlight = {
      capture,
      result,
      dependencies: [...dependencies],
      module,
      ready: written.then(
        () => {
          if (session.flights.get(id) === flight && !currentCapture(capture))
            session.flights.delete(id)
        },
        (error: unknown) => {
          if (session.flights.get(id) === flight) session.flights.delete(id)
          throw error
        },
      ),
    }
    session.flights.set(id, flight)
    return flight
  }
  /**
   * Extract `code`, what the module `id` holds, in `environment`. The dev
   * server records what it served.
   */
  function extractSource(id: string, code: string, environment: string) {
    const fileName = id.split('?')[0]
    let rel = relative(dirname(id), cssDir).replaceAll('\\', '/')
    if (!rel.startsWith('./')) rel = `./${rel}`
    const output = (() => {
      using output = reading(() =>
        compiler.codeExtract(
          fileName,
          code,
          libPackage,
          rel,
          singleCss,
          true,
          false,
          importAliases,
        ),
      )
      return {
        code: output.code,
        css: output.css,
        map: output.map,
        cssFile: output.cssFile,
        updatedBaseStyle: output.updatedBaseStyle,
        dependencies: output.dependencies,
        givenMarkers: output.givenMarkers,
        selectedMarkers: output.selectedMarkers,
      }
    })()
    markers.record(fileName, code, output)
    // The page reports evaluating each module, in the version the dev
    // server serves, for the updates of a restart
    let version: number | undefined
    if (hmr && environment === 'client') {
      const known = versions.get(id)
      version = known?.[0] === output.code ? known[1] : ++lastVersion
      versions.set(id, [output.code, version])
    }
    const module: ServedModule = {
      file: resolve(fileName),
      input: code,
      read: reservation.source(fileName) === code,
      output: output.code,
      inert:
        output.code === code &&
        !output.css &&
        !output.cssFile &&
        !output.updatedBaseStyle,
      version,
    }
    if (isServe) serve(environment, id, module)
    return {
      ...output,
      module,
      served:
        version === undefined
          ? output.code
          : output.code + hmrFooter(id, version),
    }
  }
  /** Record that the dev server served `module` as `id` in `environment` */
  function serve(environment: string, id: string, module: ServedModule) {
    let modules = served.get(environment)
    if (!modules) served.set(environment, (modules = new Map()))
    modules.set(id, module)
  }
  /** The source of the sheet `fileName` the `load` hook gives */
  function loadSheet(fileName: string) {
    const fileNum = getFileNumByFilename(fileName)
    const css = compiler.getCss(fileNum, false)
    cssMap.set(fileNum, css)
    if (isServe) loadedCss.set(fileName, css)
    // The bundler emits two assets whose sources match as one file, so two
    // sheets that are equal when loaded (empty ones, say) would share a file
    // and `generateBundle` would give it one sheet. Name each sheet in its
    // source to keep them apart; `generateBundle` replaces the source.
    return isServe ? css : `/*! ${fileName} */${css}`
  }
  // A deleted source file is never transformed again, so its styles stay in
  // the sheet until the engine forgets the file. Every sheet written so far
  // is written again; only the ones that changed reach the disk.
  async function removeSource(id: string) {
    // A removed file takes its slots out of the engine
    touchEngine(compiler)
    if (!compiler.removeFile(id.split('?')[0])) return
    await Promise.all(
      [...new Set(['devup-ui.css', ...writtenCss.keys()])].map((fileName) =>
        writeCssFile(
          fileName,
          compiler.getCss(getFileNumByFilename(fileName), false),
        ),
      ),
    )
  }
  const plugin = {
    name: 'devup-ui',
    // The compiler sheet and transform state are intentionally shared. Vite
    // otherwise recreates this plugin for every environment build, which makes
    // each environment independently emit the same CSS asset.
    sharedDuringBuild: true,
    async configResolved(config) {
      const session = rotateExtractionSession()
      if (!ownsEngine) configureEngine()
      resolvedConfig = config
      isServe = config?.command === 'serve'
      startBuildTransforms(config)
      dropsMarkers =
        !isServe && !config?.build?.watch && config?.isProduction === true
      markers.reset()
      projectRoot = config?.root ?? process.cwd()
      locate(projectRoot)
      // Vite ids are POSIX absolute paths
      compiler.setModuleResolver(
        createModuleResolver({
          cwd: projectRoot,
          conditions: viteImportConditions(config),
          toId: (path) => path.replaceAll('\\', '/'),
        }),
      )
      if (!existsSync(distDir)) await mkdir(distDir, { recursive: true })
      await writeFile(join(distDir, '.gitignore'), '*', 'utf-8')
      await writeFile(
        join(distDir, 'compat.d.ts'),
        createCompatTypes(importAliases),
        'utf-8',
      )
      // A dev server or `vite build --watch` outlives a broken devup.json
      await refreshConfig(isServe || !!config?.build?.watch)
      numberFiles()
      reservation.configure(config)
      if (extractionSession === session) session.ready = true
    },
    async buildApp(builder) {
      for (const environment of Object.values(builder.environments)) {
        reservation.configure({
          ...builder.config,
          environments: {
            [environment.name]: environment.config,
          },
        })
      }
    },
    configureServer(server) {
      if (watcherSession === extractionSession) rotateExtractionSession()
      stopWatching?.()
      watcherSession = extractionSession
      for (const environment of Object.values(server.environments ?? {})) {
        reservation.configure({
          ...server.config,
          environments: {
            [environment.name]: environment.config,
          },
        })
      }
      const watching = createServerWatch(
        server.watcher,
        reservation,
        compiledDependencies.remove,
      )
      watchConfigInputs = () =>
        watching.add([
          ...configFiles,
          ...activeConfigFiles,
          ...tailwindFiles,
          ...activeTailwindFiles,
        ])
      watchConfigInputs()
      devServer = server
      // Which pages are connected, and which of them tell what they run
      const hot = server.environments?.client?.hot
      const pages = {
        connected: new Set<unknown>(),
        ready: new Set<unknown>(),
        waits: new Set<(page: unknown) => void>(),
      }
      if (hot) {
        hot.on('vite:client:connect', (_data: unknown, page: unknown) => {
          pages.connected.add(page)
        })
        hot.on('vite:client:disconnect', (_data: unknown, page: unknown) => {
          pages.connected.delete(page)
          pages.ready.delete(page)
          for (const wait of pages.waits) wait(page)
        })
        hot.on(HMR_APPLIED, (_data: unknown, page: unknown) => {
          for (const wait of pages.waits) wait(page)
        })
        hot.on(HMR_HELLO, (_data: unknown, page: unknown) => {
          pages.ready.add(page)
        })
        hmr = pages
      }
      stopWatching = () => {
        watching.close()
        watchConfigInputs = undefined
        if (devServer === server) devServer = undefined
        if (hmr === pages) hmr = undefined
      }
    },
    async buildStart() {
      if (!extractCss) return
      await reservation.reserve()
      markers.scanned(reservation.markerSelections, reservation.reservedIds)
      for (const dependency of reservation.dependencies)
        this.addWatchFile(dependency)
    },
    config(this: { meta?: ConfigHookMeta } | void, userConfig: UserConfig) {
      isRolldown = this?.meta?.rolldownVersion !== undefined
      const theme = loadDefaultTheme(userConfig?.root)
      const define: Record<string, string> = {}
      if (theme) {
        define['process.env.DEVUP_UI_DEFAULT_THEME'] = JSON.stringify(theme)
      }
      const ret: Omit<UserConfig, 'plugins'> = {
        define,
        optimizeDeps: {
          exclude: [...include, '@devup-ui/components', '@devup-editor/react'],
        },
        ssr: {
          noExternal: [...include, /@devup-ui/, /@devup-editor/],
        },
      }
      if (extractCss) {
        ret.build = createCssChunkBuildOptions(this?.meta, userConfig)
      }
      return ret
    },
    apply() {
      return true
    },
    // Build only: the dev server names no assets.
    outputOptions(options) {
      if (!extractCss) return
      return {
        ...options,
        assetFileNames: hashSheetAssetNames(options.assetFileNames, (info) =>
          getFinishedSheet(assetNames(info)),
        ),
      }
    },
    closeBundle() {
      rotateExtractionSession()
      closing = true
      stopWatching?.()
      if (ownedWork === 0) return releaseBuild()
      drained ??= Promise.withResolvers<void>()
      return drained.promise
    },
    async watchChange(id, change) {
      reservation.invalidate(id, undefined, change?.event)
      if (change?.event === 'delete') await own(removeSource)(id)
      if (isConfigFile(id) || (isTailwindFile(id) && existsSync(id))) {
        try {
          await own(refreshConfig)(true)
        } catch (error) {
          console.error(error)
        }
      }
    },
    // Runs once per environment. Vite 6+ ignores `handleHotUpdate` on a plugin
    // that defines this hook, so the devup.json reload lives here as well.
    async hotUpdate({ file, modules, timestamp, type }) {
      reservation.invalidate(file, timestamp, type)
      const { environment } = this
      for (const id of compiledDependencies.consumers(environment.name, file)) {
        const consumer = environment.moduleGraph.getModuleById(id)
        if (consumer)
          environment.moduleGraph.invalidateModule(
            consumer,
            new Set(),
            timestamp,
            true,
          )
      }
      // The plugin updates the page's sheets as it writes them
      // (`updateSheet`). A module runner cannot apply CSS, so Vite answers a
      // sheet change in a server environment with a full reload: the render
      // restarts mid-request, and the modules it transforms again write their
      // sheets again. Server environments only reference sheets by URL.
      if (isSheet(file)) return []
      if (environment.config.consumer === 'server') return
      const isDevupFile = isConfigFile(file)
      const isTailwind = isTailwindFile(file) && existsSync(file)
      if (!isDevupFile && !isTailwind) {
        return
      }

      const themeError = await own(refreshConfig)(true)

      const invalidatedModules = new Set<EnvironmentModuleNode>()
      // A Tailwind class compiles from the definitions of the Tailwind CSS, so
      // every module is compiled again
      for (const mod of isTailwind
        ? environment.moduleGraph.idToModuleMap.values()
        : new Set([
            ...modules,
            ...(environment.moduleGraph.getModulesByFile(
              resolve(cssDir, 'devup-ui.css').replaceAll('\\', '/'),
            ) ?? []),
          ])) {
        environment.moduleGraph.invalidateModule(
          mod,
          invalidatedModules,
          timestamp,
          true,
        )
      }
      environment.hot.send(themeUpdate(themeError))
      return []
    },
    // Vite 5 fallback: Vite 6+ does not call this hook when `hotUpdate` exists.
    async handleHotUpdate({ file, server, modules, timestamp }) {
      reservation.invalidate(file, timestamp)
      for (const id of compiledDependencies.consumers('client', file)) {
        const consumer = server.moduleGraph.getModuleById(id)
        if (consumer)
          server.moduleGraph.invalidateModule(
            consumer,
            new Set(),
            timestamp,
            true,
          )
      }
      // The plugin updates the page's sheets as it writes them
      if (isSheet(file)) return []
      const isDevupFile = isConfigFile(file)
      const isTailwind = isTailwindFile(file) && existsSync(file)
      if (!isDevupFile && !isTailwind) {
        return
      }

      const themeError = await own(refreshConfig)(true)

      const invalidatedModules = new Set<ModuleNode>()
      for (const mod of isTailwind
        ? server.moduleGraph.idToModuleMap.values()
        : new Set([
            ...modules,
            ...(server.moduleGraph.getModulesByFile(
              resolve(cssDir, 'devup-ui.css').replaceAll('\\', '/'),
            ) ?? []),
          ])) {
        server.moduleGraph.invalidateModule(
          mod,
          invalidatedModules,
          timestamp,
          true,
        )
      }
      server.ws.send(themeUpdate(themeError))
      return []
    },
    resolveId(id, importer) {
      const fileName = basename(id).split('?')[0]
      if (
        DEVUP_CSS_FILE_RE.test(fileName) &&
        resolve(importer ? join(dirname(importer), id) : id) ===
          resolve(join(cssDir, fileName))
      ) {
        if (!isServe) return join(cssDir, fileName)
        // Vite reserves `v` for immutable dependency caching, not generated CSS.
        return join(
          cssDir,
          `${fileName}?devup-revision=${sheetRevisions.get(fileName) ?? 0}`,
        )
      }
    },
    load(id) {
      const fileName = basename(id).split('?')[0]
      if (!DEVUP_CSS_FILE_RE.test(fileName)) return
      // The dev server serves the sheet of a settled engine, never one from
      // a restart; the transforms report a reservation that fails
      if (isServe && reservation.prepared !== reservation.revision) {
        const sheet = () => loadSheet(fileName)
        return reservation.reserve().then(sheet, sheet)
      }
      return loadSheet(fileName)
    },
    enforce: 'pre',
    async transform(code, id) {
      if (!SOURCE_FILE_REGEX.test(id.split('?')[0].toLowerCase())) return
      return extractModule.call(this, code, id)
    },
    renderChunk(code, chunk) {
      if (!extractCss || !dropsMarkers) return null
      return markers.renderChunk(code, chunk, this)
    },
    async generateBundle(_options, bundle) {
      if (!extractCss) return
      const writesOutput = this.environment?.config.build?.write !== false
      const cssFiles = new Set<string>()
      const emptySheets = new Set<string>()
      const sheets = environmentSheets.emit(this.environment?.name ?? 'client')
      const config = this.environment?.config ?? resolvedConfig
      const load = requireFromVite(projectRoot)

      // `load` can only snapshot the sheet as it stood when the module was
      // pulled in, and module order varies per build, so the emitted asset was
      // neither complete nor reproducible. Every transform has run by now, so
      // re-read each file's finished sheet instead. Applies to `devup-ui-N.css`
      // too, not just the base sheet.
      for (const file of Object.keys(bundle)) {
        const asset = bundle[file]
        if (!asset.name) continue
        const cssName = getDevupCssChunkName(asset.name)
        if (!cssName) continue
        if (!('source' in asset)) continue
        const fileNum = getFileNumByFilename(cssName)
        const source = compiler.getCss(fileNum, false)
        asset.source = finishCss(source, config, load, isRolldown)
        sheets.set(fileNum, source)
        cssFiles.add(file)
        if (source === '') emptySheets.add(file)
      }
      dropEmptySheets(bundle as unknown as ForwardableBundle, emptySheets)

      const environment = this.environment
      if (!environment || !writesOutput) return
      if (environment.config.consumer === 'client') {
        const undo = getRscServerBundles(resolvedConfig).map((serverBundle) =>
          parkForwardedCss(
            bundle as unknown as ForwardableBundle,
            serverBundle,
          ),
        )
        restoreForwardedCss = (outputBundle) => {
          for (const restore of undo) restore(outputBundle)
        }
      }
    },
  } satisfies Plugin
  const restorePlugin: Plugin = {
    name: 'devup-ui:restore-forwarded-css',
    enforce: 'post',
    sharedDuringBuild: true,
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        restoreForwardedCss?.(bundle as unknown as ForwardableBundle)
        restoreForwardedCss = undefined
      },
    },
  }
  // The dev server only: the module every page runs first, which tells the
  // dev server what the page evaluated
  const hmrPlugin: Plugin = {
    name: 'devup-ui:hmr',
    apply: 'serve',
    resolveId: {
      filter: { id: /^virtual:devup-ui-hmr$/ },
      handler(id) {
        if (id === HMR_CLIENT_ID) return `\0${HMR_CLIENT_ID}`
      },
    },
    load: {
      filter: { id: /^\0virtual:devup-ui-hmr$/ },
      handler(id) {
        if (id === `\0${HMR_CLIENT_ID}`) return hmrClientSource()
      },
    },
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: { type: 'module', src: `/@id/__x00__${HMR_CLIENT_ID}` },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
  // An MDX plugin runs in the normal or `pre` phase; this one runs after it.
  const mdxPlugin: Plugin = {
    name: 'devup-ui:mdx',
    sharedDuringBuild: true,
    enforce: 'post',
    transform: {
      filter: { id: MDX_ID_FILTER },
      handler: own(async function (this: TransformContext, code, id) {
        if (!MDX_FILE_RE.test(id.split('?')[0])) return
        return extractModule.call(this, code, id)
      }),
    },
  }
  return [
    {
      ...plugin,
      configResolved: own(plugin.configResolved, true),
      buildStart: own(plugin.buildStart),
      resolveId: {
        filter: { id: DEVUP_CSS_ID_FILTER },
        handler: plugin.resolveId,
      },
      load: { filter: { id: DEVUP_CSS_ID_FILTER }, handler: plugin.load },
      transform: {
        filter: { id: { include: SOURCE_ID_FILTER, exclude: excludeRegex } },
        handler: own(plugin.transform),
      },
    },
    restorePlugin,
    mdxPlugin,
    environmentSheets.plugin,
    hmrPlugin,
  ]
}
