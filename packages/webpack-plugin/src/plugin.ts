import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'

import {
  type AtomHoistPlan,
  beginBuild,
  buildCanonicalMap,
  collectNumberedFiles,
  ComponentMarkerLedger,
  computeFileReach,
  computeReachableFiles,
  createCompatTypes,
  createModuleResolver,
  createNodeModulesExcludeRegex,
  createStructureTracker,
  createThemeInterfaceArgs,
  type CustomShorthands,
  type DevupCompiler,
  type DevupUIBasePluginOptions,
  engineEpoch,
  esmImportConditions,
  extractedNeedles,
  getBuildOwnership,
  getFileNumByFilename,
  type ImportAliases,
  loadCompiler,
  loadDevupConfigSync,
  mergeImportAliases,
  movedFiles,
  normalizeShorthands,
  normalizeStylexOptions,
  planAtomHoist,
  readJsxImportSource,
  recordResolutions,
  registerMarkerLedger,
  reservationGraph,
  type ReservationInput,
  type ReservationInventory,
  reservationRoutes,
  type ResolutionLog,
  resolveDevupFile,
  resolveProjectPath,
  seedFileNumbers,
  setupWarning,
  SOURCE_FILE_REGEX,
  type StaticImportGraph,
  type StylexStyleResolution,
  tailwindCssFiles,
  touchEngine,
  type WasmImportAliases,
  watchSourceFiles,
  withRouteShells,
  withTailwindCss,
} from '@devup-ui/plugin-utils'
import { type Compiler, type RuleSetRule } from 'webpack'

import {
  dropCarry,
  type EngineCarry,
  keepCarry,
  resolvesAlike,
  sameInputs,
  takeableCarry,
} from './carry'
import { MARKER_BUILD_INFO, stripComponentMarkers } from './component-markers'
import { createWebpackReservation } from './reservation'
import { servedCss } from './served-css'
import { compileOnStaleCss } from './stale-css'
import { extractionKey, warmedOutputs } from './warmed'
import { reconcileWatchCss, reconcileWatchCssAtFinishMake } from './watch-css'
import { createWatchedSources, watcherOptions } from './watched-sources'

/** The file a webpack module was built from, without its query */
function moduleFile(module: object): string | undefined {
  const resource: unknown = Reflect.get(module, 'resource')
  return typeof resource === 'string'
    ? resource.replace(/[?#].*$/s, '')
    : undefined
}

/** The source directories a reservation finds files in, that exist */
function sourceRoots(root: string): string[] {
  return [
    ...new Set(
      [process.cwd(), root].flatMap((base) =>
        ['src', 'app'].map((name) => resolve(base, name)),
      ),
    ),
  ].filter((directory) => existsSync(directory))
}

/** The graph of the files a reservation discovered */
interface DiscoveredGraph {
  readonly graph: StaticImportGraph
  /** The modules webpack's entries resolve to */
  readonly entries: string[]
  /** The routes atom hoisting counts, `computeFileReach` entries */
  readonly routes: string[]
  /** The files the discovery read */
  readonly inputs: readonly ReservationInput[]
}

/** A discovered graph and the plan the engine is set up with of it */
interface PlannedGraph extends DiscoveredGraph {
  readonly canonicalMap: Record<string, string>
  /** The atom hoist plan; `undefined` when atom hoisting is off */
  readonly hoist: AtomHoistPlan | null | undefined
  /** `canonicalMap` and `hoist`, as one string */
  readonly plan: string
}

/** What a build takes over of the engine and leaves in it (see `EngineCarry`) */
interface BuildCarry {
  /** What the build took over, until it checks it when it prepares */
  taken: EngineCarry | undefined
  /** What the next build may take over once this one ends */
  leaves: EngineCarry | undefined
}

export interface DevupUIWebpackPluginOptions extends Pick<
  DevupUIBasePluginOptions,
  'engine' | 'licenseBanner' | 'stylex'
> {
  package: string
  cssDir: string
  devupFile: string
  distDir: string
  watch: boolean
  debug: boolean
  include: string[]
  singleCss: boolean
  prefix?: string
  shorthands?: CustomShorthands
  /**
   * Atom-level route-aware hoisting threshold. Defaults to 2; 0 disables it.
   * Positive thresholds are clamped to >= 2. Canonical buckets reached by at
   * least this many routes use global short counter names in devup-ui.css;
   * other buckets keep per-file counter names in their per-route chunks.
   * Fewer than two routes yields no hoisted plan. Ignored when singleCss is true.
   *
   * Composes with single-importer collapse: files used by exactly one importer
   * still merge into that importer's bucket (deduplicating their identical
   * atoms), and atom hoisting then shares atoms across the remaining buckets.
   */
  atomHoist?: number
  /**
   * Import aliases for redirecting imports from other CSS-in-JS libraries
   * Merged with defaults: @emotion/styled, styled-components, @vanilla-extract/css
   * Set to `false` to disable specific aliases
   */
  importAliases?: ImportAliases
  /** Adapter-owned complete extraction set; undefined keeps generic entry reachability. */
  readonly productionPrewarmFiles?: readonly string[]
  /**
   * Count a Next.js route shell that wraps every route (the root `layout` or
   * `template`, `pages/_app`) as part of those routes rather than as a route
   * of its own when hoisting atoms. Set by the Next.js plugin for production
   * builds.
   */
  readonly routeShells?: boolean
}

export class DevupUIWebpackPlugin {
  options: Omit<DevupUIWebpackPluginOptions, 'importAliases'>
  sheetFile: string
  classMapFile: string
  fileMapFile: string
  private importAliases: WasmImportAliases = {}
  private readonly normalizedShorthands: Record<string, readonly string[]>
  private readonly styleResolution: StylexStyleResolution
  private readonly compiler: DevupCompiler
  /** The path options as given, resolved against the project root */
  private readonly paths: Pick<
    Partial<DevupUIWebpackPluginOptions>,
    'cssDir' | 'devupFile' | 'distDir' | 'importAliases'
  > & { readonly productionPrewarmFiles?: readonly string[] }
  /** Webpack's `context` once applied; the working directory before */
  private root = process.cwd()
  /** What the scan and the loaders report of component-selector markers */
  private readonly markers = new ComponentMarkerLedger()

  constructor({
    package: libPackage = '@devup-ui/react',
    devupFile,
    distDir = 'df',
    cssDir,
    watch = false,
    debug = false,
    include = [],
    singleCss = false,
    engine = 'native',
    prefix,
    licenseBanner = true,
    shorthands,
    stylex,
    atomHoist = 2,
    productionPrewarmFiles,
    routeShells = false,
    importAliases: userImportAliases,
  }: Partial<DevupUIWebpackPluginOptions> = {}) {
    this.normalizedShorthands = normalizeShorthands(shorthands ?? {})
    this.styleResolution = normalizeStylexOptions(stylex)
    this.compiler = loadCompiler(engine)
    touchEngine(this.compiler)
    this.compiler.registerShorthands(this.normalizedShorthands)
    this.compiler.setStylexStyleResolution(this.styleResolution)
    this.paths = {
      cssDir,
      devupFile,
      distDir,
      importAliases: userImportAliases,
      productionPrewarmFiles,
    }

    this.options = {
      package: libPackage,
      cssDir: '',
      devupFile: '',
      distDir,
      watch,
      debug,
      include,
      singleCss,
      engine,
      prefix,
      licenseBanner,
      shorthands,
      atomHoist,
      productionPrewarmFiles: undefined,
      routeShells,
    }
    this.sheetFile = ''
    this.classMapFile = ''
    this.fileMapFile = ''
    this.locate(this.root)
  }

  /**
   * Resolve the path options, the tsconfig and the extraction ids against the
   * project root, so a build started from a parent directory (as monorepo
   * tools do) reads and writes the same files as one started from the root
   */
  private locate(root: string) {
    this.root = root
    const {
      cssDir,
      devupFile,
      distDir = 'df',
      productionPrewarmFiles,
    } = this.paths
    this.options = {
      ...this.options,
      distDir: resolveProjectPath(root, distDir),
      cssDir:
        cssDir === undefined
          ? resolve(root, distDir, 'devup-ui')
          : resolveProjectPath(root, cssDir),
      devupFile: resolveDevupFile(root, devupFile),
      productionPrewarmFiles:
        productionPrewarmFiles === undefined
          ? undefined
          : [
              ...new Set(
                productionPrewarmFiles.map((file) =>
                  relative(
                    root,
                    resolve(root, file.replaceAll('\\', '/')),
                  ).replaceAll('\\', '/'),
                ),
              ),
            ].sort(),
    }
    this.importAliases = mergeImportAliases(
      this.paths.importAliases,
      readJsxImportSource(root),
    )
    this.sheetFile = join(this.options.distDir, 'sheet.json')
    this.classMapFile = join(this.options.distDir, 'classMap.json')
    this.fileMapFile = join(this.options.distDir, 'fileMap.json')
  }

  /** The files the project's Tailwind CSS is read from */
  tailwindFiles: string[] = []

  /**
   * devup.json and every config it `extends`, read or not: editing, adding
   * or deleting one reloads the theme
   */
  configFiles: string[] = []

  /**
   * Why the theme is empty in watch mode: every compilation reports it until
   * devup.json loads again.
   */
  themeError: unknown = undefined

  writeDataFiles() {
    touchEngine(this.compiler)
    const inputs = new Set<string>()
    try {
      const config = loadDevupConfigSync(this.options.devupFile, inputs)
      const theme = withTailwindCss(config.theme ?? {}, config)

      this.compiler.registerTheme(theme)
      this.theme = JSON.stringify(theme)
      this.tailwindFiles = tailwindCssFiles(config)
      // Written even when empty, so tokens removed from the theme leave no
      // stale declarations behind.
      writeFileSync(
        join(this.options.distDir, 'theme.d.ts'),
        this.compiler.getThemeInterface(
          ...createThemeInterfaceArgs(this.options.package),
        ),
        { encoding: 'utf-8' },
      )
      this.themeError = undefined
    } catch (error) {
      // A one-shot build fails on a theme it cannot load or register: an
      // empty theme would ship unstyled output. A watcher keeps running, since
      // devup.json may be mid-edit, and reports the error until it is fixed.
      if (!this.options.watch) throw error
      console.error(error)
      this.compiler.registerTheme({})
      this.themeError = error
    } finally {
      this.configFiles = [
        ...new Set([resolve(this.options.devupFile), ...inputs]),
      ]
    }
    if (!existsSync(this.options.cssDir))
      mkdirSync(this.options.cssDir, { recursive: true })
    if (this.options.watch)
      writeFileSync(
        join(this.options.cssDir, 'devup-ui.css'),
        this.compiler.getCss(null, false),
      )
  }

  /** The atoms the routes of a graph share */
  private planHoist(
    graph: StaticImportGraph,
    routes: string[],
    canonicalMap: Record<string, string>,
    atomHoist: number,
  ): AtomHoistPlan | null {
    const cwd = this.root
    const reach = this.options.routeShells
      ? withRouteShells(graph, routes, cwd)
      : { graph, routes }
    return planAtomHoist(
      canonicalMap,
      computeFileReach({
        srcDir: cwd,
        cwd,
        keyBy: 'cwd-relative',
        graph: reach.graph,
        entries: reach.routes,
      }),
      atomHoist,
    )
  }

  /** The canonical map and, with `atomHoist`, the atom hoist plan of a graph */
  private planGraph(
    discovered: DiscoveredGraph,
    atomHoist: number | undefined,
  ): PlannedGraph {
    const { graph, routes } = discovered
    const cwd = this.root
    const canonicalMap = buildCanonicalMap({
      srcDir: cwd,
      cwd,
      keyBy: 'cwd-relative',
      graph,
    })
    const hoist =
      atomHoist === undefined
        ? undefined
        : this.planHoist(graph, routes, canonicalMap, atomHoist)
    return {
      ...discovered,
      canonicalMap,
      hoist,
      plan: JSON.stringify([canonicalMap, hoist ?? null]),
    }
  }

  /**
   * Merge the files only one module imports into its stylesheet (single-importer
   * collapse, always) and, with `atomHoist`, plan the atoms the routes share,
   * from the graph of the files `discover` finds, which it returns. The
   * webpack loader passes the id relative to the project root as the
   * extraction filename, so the graph maps use root-relative keys (keyBy:
   * 'cwd-relative', with the root as `cwd`). Mirrors next-plugin's pre-pass.
   * Planned `again` during a watch, it also takes out what the plan before
   * installed that this one does not, as an engine that starts without it.
   */
  private installGraph(
    discover: () => DiscoveredGraph,
    atomHoist: number | undefined,
    again = false,
  ): PlannedGraph | undefined {
    try {
      const planned = this.planGraph(discover(), atomHoist)
      touchEngine(this.compiler)
      this.compiler.importCanonicalMap(planned.canonicalMap)
      if (planned.hoist) {
        this.compiler.importFileRoutes(planned.hoist.reachByBucket)
        this.compiler.setAtomHoist(planned.hoist.threshold)
      } else if (planned.hoist === null) {
        if (again) this.dropHoist()
        else
          console.info(
            '[devup-ui] fewer than 2 routes were detected; atom hoisting is a no-op (single-entry/SPA).',
          )
      }
      return planned
    } catch (error) {
      if (again) {
        // As a start whose graph fails: nothing merged, nothing hoisted
        this.compiler.importCanonicalMap({})
        if (atomHoist !== undefined) this.dropHoist()
      }
      if (
        !this.options.watch &&
        this.options.productionPrewarmFiles !== undefined
      )
        throw error
      // Best-effort; on failure canonical() is the identity (no merge) and atom
      // hoisting stays off.
      console.warn(
        setupWarning(
          'webpack import graph',
          error,
          atomHoist === undefined
            ? 'Classes are not merged across files only one module imports.'
            : 'Classes are not merged across files only one module imports, and atom hoisting is off.',
        ),
      )
    }
  }

  /** Stop hoisting atoms, as an engine whose graph plans no hoisting */
  private dropHoist() {
    this.compiler.importFileRoutes({})
    this.compiler.setAtomHoist(null)
  }

  /**
   * Write the compiler state files that differ from what the engine holds.
   * Every module an Rspack watch compiles depends on them.
   */
  private writeState() {
    for (const [file, content] of [
      [this.sheetFile, this.compiler.exportSheet()],
      [this.classMapFile, this.compiler.exportClassMap()],
      [this.fileMapFile, this.compiler.exportFileMap()],
    ] as const)
      if (!existsSync(file) || readFileSync(file, 'utf-8') !== content)
        writeFileSync(file, content)
  }

  /** Resolve imports as the loader does, to ids relative to the root */
  private moduleResolver(conditions: readonly string[] | undefined) {
    const cwd = this.root
    return createModuleResolver({
      cwd,
      toId: (path) => relative(cwd, path).replaceAll('\\', '/'),
      conditions,
    })
  }

  /** The CSS directory relative to the directory of `file`, as the loader passes it */
  private relCssDir(file: string): string {
    const relCssDir = relative(dirname(file), this.options.cssDir).replaceAll(
      '\\',
      '/',
    )
    return relCssDir.startsWith('./') ? relCssDir : `./${relCssDir}`
  }

  /** The `extractionKey` the loader looks a warmed output up with */
  private warmKey(
    relCssDir: string,
    conditions: readonly string[] | undefined,
  ): string {
    return extractionKey(
      this.options.package,
      relCssDir,
      this.options.singleCss,
      this.importAliases,
      this.root,
      conditions,
    )
  }

  /** Pass the warmed outputs on to loaders that resolve with `conditions` */
  private rekeyWarmedOutputs(conditions: readonly string[] | undefined) {
    const warmed = warmedOutputs(this.compiler)
    for (const [id, output] of warmed)
      warmed.set(id, {
        ...output,
        key: this.warmKey(this.relCssDir(resolve(this.root, id)), conditions),
      })
  }

  /** The theme `writeDataFiles` registered last, as a string */
  private theme = ''

  /** What the engine is set up with: the options and the theme */
  private settings(): string {
    return JSON.stringify([
      this.options,
      this.importAliases,
      this.normalizedShorthands,
      this.styleResolution,
      this.theme,
    ])
  }

  /**
   * Extract the source files the entries reach into
   * the shared compiler sheet, in path order, so that a stylesheet built on
   * its first import holds the styles of every one (all collapsed members of a
   * bucket, and the shared base), not just those of the modules webpack
   * happened to build first. Mirrors the loader's `codeExtract` call (same
   * filename keying + options) so re-extraction during compilation is
   * idempotent. Generic entry discovery remains best-effort; an adapter's
   * complete set is authoritative and its read failures must fail the build.
   * A file that fails to extract is skipped with a warning either way: its
   * loader reports the error if webpack compiles it.
   */
  private prewarmExtractor(
    discovered: DiscoveredGraph | undefined,
    { resolve: resolveOptions }: Compiler['options'],
    resolutions: ResolutionLog,
  ) {
    const warmed = warmedOutputs(this.compiler)
    warmed.clear()
    try {
      const cwd = this.root
      const conditions = esmImportConditions(resolveOptions)
      // The same resolver as the loader's, so imported constants and
      // stylesheets extract to the classes the loader emits
      this.compiler.setModuleResolver(
        recordResolutions(this.moduleResolver(conditions), resolutions),
      )
      const files =
        this.options.productionPrewarmFiles?.map((file) =>
          resolve(cwd, file),
        ) ?? this.reachableFiles(discovered)
      if (this.options.productionPrewarmFiles !== undefined) {
        seedFileNumbers(this.compiler, [...this.options.productionPrewarmFiles])
      }
      for (const file of files) {
        const relativePath = relative(cwd, file).replaceAll('\\', '/')
        const relCssDir = this.relCssDir(file)
        const source = readFileSync(file, 'utf-8')
        try {
          const output = this.compiler.codeExtract(
            relativePath,
            source,
            this.options.package,
            relCssDir,
            this.options.singleCss,
            false,
            true,
            this.importAliases,
          )
          try {
            warmed.set(relativePath, {
              source,
              key: this.warmKey(relCssDir, conditions),
              code: output.code,
              map: output.map,
              cssFile: output.cssFile,
              dependencies: output.dependencies,
              givenMarkers: output.givenMarkers,
              selectedMarkers: output.selectedMarkers,
            })
          } finally {
            output.free()
          }
        } catch (error) {
          // Next's set covers every source file, including ones no route
          // imports, so a file the warm-up cannot extract must not fail the
          // build. It stays out of the warm-up: when webpack compiles it, its
          // loader extracts it again and fails the build with the same error.
          console.warn(
            setupWarning(
              `webpack stylesheet warm-up of ${relativePath}`,
              error,
              'The file is skipped; if webpack compiles it, the build fails with this error.',
            ),
          )
        }
      }
    } catch (error) {
      if (this.options.productionPrewarmFiles !== undefined) throw error
      // Best-effort warm-up; on failure the css-loader still serves whatever
      // atoms were extracted, matching pre-fix behavior.
      console.warn(
        setupWarning(
          'webpack stylesheet warm-up',
          error,
          'A stylesheet webpack builds before every file it holds is extracted can miss their styles.',
        ),
      )
    }
  }

  /**
   * Whether a rule this plugin adds may load `module`: a source file outside
   * the excluded packages, an MDX document or a stylesheet of the CSS
   * directory, by its resource or by the resource its rules match instead
   */
  private mayLoad(module: object, excluded: RegExp): boolean {
    return ['resource', 'matchResource'].some((key) => {
      const resource: unknown = Reflect.get(module, key)
      if (typeof resource !== 'string') return false
      const path = resource.replace(/[?#].*$/s, '')
      return (
        path.startsWith(this.options.cssDir) ||
        (!excluded.test(path) &&
          (SOURCE_FILE_REGEX.test(path) || /\.mdx$/i.test(path)))
      )
    })
  }

  /**
   * Number every file the build can extract in path order, so class prefixes
   * do not depend on which file a worker reaches first (debug builds). Numbers
   * already handed out (a restored map in watch mode) stay.
   */
  private numberFiles() {
    if (!this.options.debug) return
    try {
      const cwd = this.root
      seedFileNumbers(
        this.compiler,
        collectNumberedFiles({
          roots: [resolve(cwd, 'src')],
          include: this.options.include,
          cwd,
          needles: extractedNeedles(this.options.package, this.importAliases),
          importAliases: this.importAliases,
          toId: (path) => relative(cwd, path).replaceAll('\\', '/'),
        }),
      )
    } catch (error) {
      if (
        !this.options.watch &&
        this.options.productionPrewarmFiles !== undefined
      )
        throw error
      // Best-effort; numbering falls back to arrival order.
      console.warn(
        setupWarning(
          'webpack file numbering',
          error,
          'Stylesheet file numbers follow the order webpack compiles files in, so they can differ between builds of the same source.',
        ),
      )
    }
  }

  /** The files of the discovered graph webpack's entries reach, in path order */
  private reachableFiles(discovered: DiscoveredGraph | undefined): string[] {
    if (!discovered) return []
    return computeReachableFiles({
      srcDir: this.root,
      entries: discovered.entries,
      graph: discovered.graph,
    })
  }

  /**
   * Forget the source files deleted since the last compilation: they are never
   * loaded again, so their styles would otherwise stay in the sheet. The
   * stylesheet modules are built from the sheet on every compilation.
   */
  removeFiles(files: ReadonlySet<string> | undefined) {
    const cwd = this.root
    let removed = false
    if (files?.size) touchEngine(this.compiler)
    for (const file of files ?? [])
      if (this.compiler.removeFile(relative(cwd, file).replaceAll('\\', '/')))
        removed = true
    if (!removed || !this.options.watch) return
    // The next start restores the sheet without the deleted files
    writeFileSync(this.sheetFile, this.compiler.exportSheet())
    writeFileSync(this.classMapFile, this.compiler.exportClassMap())
    writeFileSync(this.fileMapFile, this.compiler.exportFileMap())
  }

  apply(compiler: Compiler) {
    // A one-shot build of the adapter's complete set may take over what the
    // one-shot build that ended last left in the engine (see `EngineCarry`)
    const taken =
      this.options.watch || this.paths.productionPrewarmFiles === undefined
        ? undefined
        : takeableCarry(this.compiler)
    // Otherwise a build starts from its own options, not from what an earlier
    // build in this process left in the engine
    const endBuild = beginBuild(taken ? {} : this.compiler)
    if (!taken) {
      // The engine may have been reset: it no longer holds what an earlier
      // warm-up extracted
      warmedOutputs(this.compiler).clear()
      dropCarry(this.compiler)
    }
    const carry: BuildCarry = { taken, leaves: taken }
    const began = getBuildOwnership().generation
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      // Left as it was set up when no other build began or ended meanwhile
      const leaves =
        getBuildOwnership().generation === began &&
        !carry.leaves?.spoiled &&
        carry.leaves?.settings === this.settings()
          ? carry.leaves
          : undefined
      endBuild()
      if (leaves) leaves.generation = getBuildOwnership().generation
      else dropCarry(this.compiler)
    }
    try {
      compiler.hooks.shutdown?.tap('DevupUIWebpackPlugin', end)
      this.initialize(compiler, carry)
    } catch (error) {
      // Webpack cannot return the compiler when apply throws, so no caller can close it.
      carry.leaves = undefined
      end()
      throw error
    }
  }

  /** Start again from an engine set up with the options alone */
  private restart() {
    this.compiler.resetBuildState()
    warmedOutputs(this.compiler).clear()
    this.configure()
    this.writeDataFiles()
  }

  /** Set the engine up with the options */
  private configure() {
    touchEngine(this.compiler)
    this.compiler.setDebug(this.options.debug)
    this.compiler.setPrefix(this.options.prefix ?? null)
    this.compiler.setLicenseBanner(this.options.licenseBanner !== false)
    this.compiler.registerShorthands(this.normalizedShorthands)
    this.compiler.setStylexStyleResolution(this.styleResolution)
  }

  private initialize(compiler: Compiler, carry: BuildCarry) {
    this.locate(resolve(compiler.options.context ?? process.cwd()))
    this.configure()
    if (!existsSync(this.options.distDir))
      mkdirSync(this.options.distDir, { recursive: true })
    writeFileSync(join(this.options.distDir, '.gitignore'), '*', 'utf-8')
    writeFileSync(
      join(this.options.distDir, 'compat.d.ts'),
      createCompatTypes(this.importAliases),
      'utf-8',
    )

    if (this.options.watch) {
      touchEngine(this.compiler)
      try {
        // load sheet
        if (existsSync(this.sheetFile))
          this.compiler.importSheet(
            JSON.parse(readFileSync(this.sheetFile, 'utf-8')),
          )
        if (existsSync(this.classMapFile))
          this.compiler.importClassMap(
            JSON.parse(readFileSync(this.classMapFile, 'utf-8')),
          )
        if (existsSync(this.fileMapFile))
          this.compiler.importFileMap(
            JSON.parse(readFileSync(this.fileMapFile, 'utf-8')),
          )
      } catch (error) {
        console.error(error)
        this.compiler.importSheet({})
        this.compiler.importClassMap({})
        this.compiler.importFileMap({})
      }
    }
    this.writeDataFiles()
    // A build set up otherwise takes nothing over
    if (carry.taken && carry.taken.settings !== this.settings()) {
      carry.taken = undefined
      this.restart()
    }

    // Per-file atom hoisting defaults to 2; 0 disables it, singleCss ignores it.
    // Configured before loaders run codeExtract, so eligible atoms receive
    // global short counter names. The selected compiler instance is shared
    // in-process with the loaders. Composes with single-importer collapse:
    // both keyed by the canonical bucket.
    const atomHoist = this.options.atomHoist
    const atomMode =
      !this.options.singleCss &&
      atomHoist !== undefined &&
      Number.isFinite(atomHoist) &&
      atomHoist > 0
    // One discovery serves the canonical map, the routes, the warm-up and the
    // first reservation, as in the Vite plugin: the reservation's, over the
    // `src` and `app` directories, the closures of webpack's entries and the
    // included packages, made with a reservation that reserves nothing.
    // Compilers that share the engine in one process (Next's server and
    // client) must all install their plan before any of them extracts, so it
    // runs here, except in a one-shot build running alone, which makes it
    // when it prepares: a compilation that builds no module the plugin loads
    // (Next's edge compiler of an app without edge routes) skips it.
    const discoverOnly = createWebpackReservation(
      this.options,
      this.importAliases,
      { reserveClassSlots: () => [], setModuleResolver() {} },
    )
    /** The discovery the next reservation takes instead of discovering again */
    let unreserved: ReservationInventory | undefined
    const excluded = createNodeModulesExcludeRegex(this.options.include)
    /** The files the discovery finds, reading each with `readSource` */
    const discoverFiles = (readSource?: (path: string) => string) => {
      let found: ReservationInventory | undefined
      discoverOnly(
        compiler.options,
        (inventory) => {
          found = inventory
        },
        undefined,
        readSource,
      )
      return found
    }
    /** The graph of a discovery */
    const graphOf = (found: ReservationInventory): DiscoveredGraph => {
      // The files the loader transforms: an entry webpack resolves into a
      // package (Next's client runtime) adds no route, so every compiler of
      // a project plans the same
      const graph = reservationGraph(found, (path) => !excluded.test(path))
      return {
        graph,
        entries: found.resolutions.entries.map((entry) => resolve(entry)),
        routes: reservationRoutes(graph, found),
        inputs: found.inputs,
      }
    }
    const discover = (): DiscoveredGraph => {
      const found = discoverFiles()
      if (!found) throw new Error('no files were discovered')
      unreserved = found
      structure.changed(found)
      return graphOf(found)
    }
    /** Tells when a watch's files change what a fresh start plans */
    const structure = createStructureTracker(() =>
      extractedNeedles(this.options.package, this.importAliases),
    )
    const hoist = atomMode ? atomHoist : undefined
    let discovered: PlannedGraph | undefined
    let undiscovered = !this.options.watch && getBuildOwnership().running === 1
    // What a one-shot build of the adapter's complete set running alone
    // prepares, the next one may take over
    const carriable =
      undiscovered && this.options.productionPrewarmFiles !== undefined
    const setUp = () => {
      undiscovered = false
      discovered = this.installGraph(discover, hoist)
      this.numberFiles()
    }
    if (!undiscovered) setUp()
    // Pre-warm the extractor so the css-loader serves COMPLETE CSS.
    //
    // Webpack builds a stylesheet module ONCE, at its FIRST import: the shared
    // base (global styles of every file) and, under collapse, a bucket's
    // devup-ui-N.css shared by several source files. Files extracted after that
    // would be missing, so the files the entries reach are extracted up front
    // (single shared compiler instance). Re-extraction by the per-file loader is
    // then idempotent (set-based atom dedup). Watch mode rebuilds stylesheets
    // through the files the loaders write instead.
    /** What the imports the preparation extracts through resolve to */
    let resolutions: ResolutionLog = new Map()
    const reserve = createWebpackReservation(
      this.options,
      this.importAliases,
      {
        reserveClassSlots: (...args) =>
          this.compiler.reserveClassSlots(...args),
        setModuleResolver: (resolver) =>
          this.compiler.setModuleResolver(
            carriable && resolver
              ? recordResolutions(resolver, resolutions)
              : resolver,
          ),
      },
      () => engineEpoch(this.compiler),
    )
    registerMarkerLedger(compiler, this.markers)
    const reserveSlots = () => {
      const inventory = unreserved
      unreserved = undefined
      reserve(compiler.options, undefined, inventory)
      this.markers.scanned(
        reserve.slots.markerSelections,
        reserve.slots.reservedIds,
      )
    }
    /**
     * Take the engine over as the build that ended last left it, when this
     * one, set up the same, would reserve and warm it up the same: the same
     * files, the same plan of them, and the same modules for every import the
     * preparation resolved
     */
    const takeOver = (taken: EngineCarry): boolean => {
      const planned = this.planGraph(discover(), hoist)
      unreserved = undefined
      const conditions = esmImportConditions(compiler.options.resolve)
      if (
        taken.spoiled ||
        !sameInputs(planned.inputs, taken.inputs) ||
        planned.plan !== taken.plan ||
        !resolvesAlike(this.moduleResolver(conditions), taken.resolutions)
      )
        return false
      this.markers.scanned(taken.selections, taken.reservedIds)
      this.rekeyWarmedOutputs(conditions)
      return true
    }
    // A one-shot build reserves and warms up when it first builds a module
    // the rules below may load, which is still before any of them extracts:
    // a compilation that builds none (Next's edge compiler of an app without
    // edge routes) does neither. Another build running alongside shares the
    // engine and may extract any time, so then both happen at the start.
    let pending = false
    const prepare = () => {
      pending = false
      const { taken } = carry
      carry.taken = undefined
      carry.leaves = undefined
      if (taken) {
        if (takeOver(taken)) {
          carry.leaves = taken
          return
        }
        this.restart()
      }
      if (undiscovered) setUp()
      resolutions = new Map()
      reserveSlots()
      this.prewarmExtractor(discovered, compiler.options, resolutions)
      if (!carriable || !discovered) return
      carry.leaves = {
        settings: this.settings(),
        inputs: discovered.inputs,
        plan: discovered.plan,
        resolutions,
        selections: reserve.slots.markerSelections,
        reservedIds: reserve.slots.reservedIds,
      }
      // Where the loaders tell it an extraction changed the engine
      keepCarry(this.compiler, carry.leaves)
    }
    const reserveBeforeCompile = () => {
      this.markers.clear()
      if (this.options.watch) reserveSlots()
      else if (getBuildOwnership().running > 1) prepare()
      else pending = true
    }
    compiler.hooks.run.tap(
      'DevupUIWebpackPluginReservation',
      reserveBeforeCompile,
    )
    if (!this.options.watch)
      compiler.hooks.watchRun.tapPromise(
        'DevupUIWebpackPluginReservation',
        async () => {
          this.removeFiles(compiler.removedFiles)
          reserveBeforeCompile()
        },
      )

    // Rspack runs this plugin through @devup-ui/rspack-plugin
    const rspack = 'rspackVersion' in compiler.webpack
    if (this.options.watch) {
      // The loaders leave the stylesheet files alone in a webpack watch
      if (!rspack)
        compileOnStaleCss(compiler.hooks, this.compiler, () =>
          compiler.watching?.invalidate(),
        )
      /**
       * The modules whose extraction a new plan changed, by path, until they
       * are built again under it
       */
      const unbuilt = new Set<string>()
      /** How many times the watch planned again */
      let replans = 0
      /** The plan every module built before must build again after */
      let everyAt = 0
      /** The plan each module was built last under, by path */
      const builtAt = new Map<string, number>()
      /**
       * What the watch's files plan changed: plan as a fresh start of the
       * same sources and the same compiler state plans before any loader
       * runs (the deleted files' styles are gone already): the canonical map
       * and atom hoisting, the file numbers, then every file's slots. The
       * modules that collapse into another stylesheet build again, and every
       * module once atom hoisting turns on or off.
       */
      const replan = (found: ReservationInventory) => {
        const before = discovered
        discovered = this.installGraph(() => graphOf(found), hoist, true)
        this.numberFiles()
        reserve.slots.invalidate()
        replans++
        for (const id of movedFiles(
          before?.canonicalMap ?? {},
          discovered?.canonicalMap ?? {},
        ))
          unbuilt.add(resolve(this.root, id))
        if (Boolean(before?.hoist) === Boolean(discovered?.hoist)) return
        everyAt = replans
        // Rspack builds again only the files it is told changed
        if (rspack)
          for (const path of found.sources.keys()) unbuilt.add(resolve(path))
      }
      compiler.hooks.thisCompilation.tap(
        'DevupUIWebpackPluginWatchCss',
        (compilation) => {
          if (this.themeError !== undefined)
            compilation.errors.push(
              new compiler.webpack.WebpackError(
                `[devup-ui] ${this.themeError instanceof Error ? this.themeError.message : String(this.themeError)}`,
              ),
            )
          if (!rspack) reconcileWatchCss(compilation, this.compiler)
        },
      )
      if (rspack) reconcileWatchCssAtFinishMake(compiler.hooks, this.compiler)
      // Webpack builds a module whose plan moved it again
      else
        compiler.hooks.thisCompilation.tap(
          'DevupUIWebpackPluginStructure',
          (compilation) => {
            compilation.hooks.buildModule.tap(
              'DevupUIWebpackPluginStructure',
              (module) => {
                const path = moduleFile(module)
                if (path === undefined) return
                unbuilt.delete(path)
                builtAt.set(path, replans)
              },
            )
            compiler.webpack.NormalModule.getCompilationHooks(
              compilation,
            ).needBuild.tapAsync(
              'DevupUIWebpackPluginStructure',
              (module, _, callback) => {
                const path = moduleFile(module)
                // Left to the other checks unless a plan since changes it
                if (
                  path !== undefined &&
                  (unbuilt.has(path) || (builtAt.get(path) ?? 0) < everyAt)
                )
                  callback(null, true)
                else callback()
              },
            )
          },
        )
      let lastModifiedTime: string | null = null
      // What the reservations read of the files webpack's own watcher
      // reports unchanged is not read again; Rspack's watcher is not relied on
      const sources = rspack ? undefined : createWatchedSources()
      compiler.hooks.watchRun.tapPromise('DevupUIWebpackPlugin', async () => {
        sources?.changed(compiler.modifiedFiles, compiler.removedFiles)
        this.removeFiles(compiler.removedFiles)
        const stamps: number[] = []
        for (const file of [...this.configFiles, ...this.tailwindFiles]) {
          stamps.push(
            await stat(file).then(
              (stats) => stats.mtimeMs,
              () => 0,
            ),
          )
        }
        const modifiedTime = stamps.join()
        if (lastModifiedTime && lastModifiedTime !== modifiedTime) {
          sources?.forget()
          this.writeDataFiles()
        }
        lastModifiedTime = modifiedTime
        const found = discoverFiles(sources?.read)
        const replanned = found !== undefined && structure.changed(found)
        if (replanned) replan(found)
        reserve.changed(compiler.options, sources?.read, found)
        if (!replanned) return
        // A fresh start writes the state its reservation holds
        this.writeState()
        // Rspack builds a module again only when told its file changed
        if (rspack && unbuilt.size) {
          compiler.modifiedFiles = new Set([
            ...(compiler.modifiedFiles ?? []),
            ...unbuilt,
          ])
          unbuilt.clear()
        }
      })
      if (sources)
        compiler.hooks.done.tap('DevupUIWebpackPluginSources', (stats) =>
          sources.watched(
            stats.compilation.fileDependencies,
            watcherOptions(compiler),
          ),
        )
      // A source file no compilation depends on (one nothing imports yet)
      // that comes or goes changes what the next start plans: the watch
      // runs again
      let compiled: { has(path: string): boolean } | undefined
      let stopSources: (() => void) | undefined
      compiler.hooks.done.tap('DevupUIWebpackPluginStructure', (stats) => {
        compiled = stats.compilation.fileDependencies
        stopSources ??= watchSourceFiles(sourceRoots(this.root), (paths) => {
          if ([...paths].some((path) => !compiled?.has(path)))
            compiler.watching?.invalidate()
        })
      })
      compiler.hooks.watchClose?.tap('DevupUIWebpackPluginStructure', () => {
        stopSources?.()
        stopSources = undefined
      })
    }
    compiler.hooks.afterCompile.tap('DevupUIWebpackPlugin', (compilation) => {
      // A config that does not exist yet is watched for being added
      for (const file of this.configFiles)
        if (existsSync(file)) compilation.fileDependencies.add(file)
        else compilation.missingDependencies.add(file)
      for (const file of this.tailwindFiles)
        compilation.fileDependencies.add(resolve(file))
    })
    compiler.options.plugins.push(
      new compiler.webpack.DefinePlugin({
        'process.env.DEVUP_UI_DEFAULT_THEME': JSON.stringify(
          this.compiler.getDefaultTheme(),
        ),
      }),
    )
    if (!this.options.watch) {
      // A stylesheet module is built on its first import, which can come before
      // the modules whose styles it holds are extracted. When one was, compile
      // once more: every module is extracted by then. Watch mode rebuilds it
      // through the stylesheet files the loaders write instead.
      let passes = 0
      compiler.hooks.run.tap('DevupUIWebpackPlugin', () => {
        passes = 0
      })
      compiler.hooks.thisCompilation.tap(
        'DevupUIWebpackPlugin',
        (compilation) => {
          const basePath = join(this.options.cssDir, 'devup-ui.css')
          // A file's stylesheet `@import`s the shared base, which the CSS
          // loaders read from disk without passing through this plugin, so it
          // must hold every style extracted so far
          const writeBase = () => {
            const css = this.compiler.getCss(null, true)
            if (
              !existsSync(basePath) ||
              readFileSync(basePath, 'utf-8') !== css
            )
              writeFileSync(basePath, css, 'utf-8')
            return css
          }
          let base = writeBase()
          const prepareNow = () => {
            try {
              prepare()
            } catch (error) {
              compilation.errors.push(
                new compiler.webpack.WebpackError(
                  `[devup-ui] ${error instanceof Error ? error.message : String(error)}`,
                ),
              )
            }
            base = writeBase()
          }
          compilation.hooks.buildModule.tap(
            'DevupUIWebpackPluginPrepare',
            (module) => {
              if (pending && this.mayLoad(module, excluded)) prepareNow()
            },
          )
          // A one-shot production build drops the markers no module selects
          if (compiler.options.mode === 'production')
            compilation.hooks.processAssets.tap(
              {
                name: 'DevupUIWebpackPluginComponentMarkers',
                stage:
                  compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE,
              },
              () => {
                if (compiler.watchMode) return
                stripComponentMarkers(
                  compiler,
                  compilation,
                  this.markers,
                  this.root,
                  relative,
                )
              },
            )
          let stale: string[] = []
          compilation.hooks.finishModules.tap('DevupUIWebpackPlugin', () => {
            if (compiler.watchMode) return
            // Every module it transforms came from webpack's cache: their
            // markers are dropped against the scan the reservation makes
            if (
              pending &&
              [...compilation.modules].some(
                (module) => module.buildInfo?.[MARKER_BUILD_INFO],
              )
            )
              prepareNow()
            const changed = new Set(
              [...servedCss(compilation)]
                .filter(
                  ([path, css]) =>
                    this.compiler.getCss(getFileNumByFilename(path), true) !==
                    css,
                )
                .map(([path]) => path),
            )
            if (this.compiler.getCss(null, true) !== base) changed.add(basePath)
            stale = [...changed]
          })
          // The next pass writes the build; this one writes none of its files
          compilation.hooks.processAssets.tap(
            {
              name: 'DevupUIWebpackPlugin',
              stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
            },
            () => {
              if (stale.length === 0 || passes > 0) return
              for (const name of Object.keys(compilation.assets))
                compilation.deleteAsset(name)
            },
          )
          compilation.hooks.needAdditionalPass.tap(
            'DevupUIWebpackPlugin',
            () => {
              if (stale.length === 0 || passes > 0) return undefined
              passes += 1
              for (const path of stale)
                writeFileSync(
                  path,
                  this.compiler.getCss(getFileNumByFilename(path), true),
                  'utf-8',
                )
              return true
            },
          )
        },
      )
      compiler.hooks.done.tapPromise('DevupUIWebpackPlugin', async (stats) => {
        if (!stats.hasErrors()) {
          const writes = [
            writeFile(
              join(this.options.cssDir, 'devup-ui.css'),
              this.compiler.getCss(null, false),
              'utf-8',
            ),
          ]
          // Prewarmed calls can omit CSS; completion must persist the final buckets.
          for (const path of servedCss(stats.compilation).keys()) {
            const fileNumber = getFileNumByFilename(path)
            if (fileNumber !== null)
              writes.push(
                writeFile(
                  path,
                  this.compiler.getCss(fileNumber, true),
                  'utf-8',
                ),
              )
          }
          await Promise.all(writes)
        }
      })
    }

    const sourceRule = {
      test: SOURCE_FILE_REGEX,
      exclude: createNodeModulesExcludeRegex(
        this.options.include,
        '.mdx.[tj]sx?$',
      ),
      enforce: 'pre',
      use: [
        {
          loader: createRequire(import.meta.url).resolve(
            '@devup-ui/webpack-plugin/loader',
          ),
          options: {
            package: this.options.package,
            engine: this.options.engine,
            root: this.root,
            cssDir: this.options.cssDir,
            sheetFile: this.sheetFile,
            classMapFile: this.classMapFile,
            fileMapFile: this.fileMapFile,
            watch: this.options.watch,
            rspack,
            singleCss: this.options.singleCss,
            importAliases: this.importAliases,
          },
        },
      ],
    } satisfies RuleSetRule
    compiler.options.module.rules.push(
      sourceRule,
      {
        test: this.options.cssDir,
        enforce: 'pre',
        use: [
          {
            loader: createRequire(import.meta.url).resolve(
              '@devup-ui/webpack-plugin/css-loader',
            ),
            options: {
              watch: this.options.watch,
              engine: this.options.engine,
            },
          },
        ],
      },
      // MDX compiles to JavaScript in a normal-phase loader such as
      // `@mdx-js/loader`: a `post` loader extracts what it compiled.
      {
        ...sourceRule,
        test: /\.mdx$/i,
        exclude: createNodeModulesExcludeRegex(this.options.include),
        enforce: 'post',
      },
    )
  }
}
