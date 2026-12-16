import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'

import {
  beginBuild,
  buildCanonicalMap,
  computeFileReach,
  computeReachableFiles,
  createCompatTypes,
  createModuleResolver,
  createNodeModulesExcludeRegex,
  createStateWriter,
  createThemeInterfaceArgs,
  type CustomShorthands,
  type DevupCompiler,
  type DevupUIBasePluginOptions,
  esmImportConditions,
  getBuildOwnership,
  getFileNumByFilename,
  type ImportAliases,
  loadCompiler,
  loadDevupConfig,
  mergeImportAliases,
  normalizeShorthands,
  normalizeStylexOptions,
  planAtomHoist,
  readJsxImportSource,
  reservationGraph,
  type ReservationInventory,
  reservationRoutes,
  resolveDevupFile,
  resolveProjectPath,
  setupWarning,
  SOURCE_FILE_REGEX,
  type StaticImportGraph,
  tailwindCssFiles,
  watchSourceFiles,
  withTailwindCss,
} from '@devup-ui/plugin-utils'
import type { RsbuildPlugin, Rspack, TransformHandler } from '@rsbuild/core'

import { createReservation, staticEntries } from './reservation'
import { ignoreToo, ownSheets } from './watch-ignore'

const PLUGIN_NAME = 'devup-ui-rsbuild-plugin'

export interface DevupUIRsbuildPluginOptions extends Pick<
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
   * Atom-level route-aware hoisting threshold. Defaults to 2; 0 disables it.
   * Positive thresholds are clamped to >= 2. Canonical buckets reached by at
   * least this many routes use global short counter names in devup-ui.css;
   * other buckets keep per-file counter names. Composes with single-importer
   * collapse and serves per-route CSS via getCss(fileNum). Routes are inferred
   * from entry points and dynamic-import targets. Fewer than two routes yields
   * no hoisted plan. Ignored when singleCss is true, including IDs/import flags
   * and shared-chunk configuration.
   *
   * On MPA, the shared base devup-ui.css (hoisted atoms) is emitted as ONE
   * shared chunk via an injected rspack `splitChunks` cacheGroup
   * (`type: 'css/mini-extract'`), so hoisting actually deduplicates across
   * entries rather than being inlined per entry.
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
  options: Omit<
    DevupUIRsbuildPluginOptions,
    'extractCss' | 'debug' | 'include'
  >,
  compiler: DevupCompiler,
  watching: boolean,
): Promise<{
  tailwindFiles: string[]
  configFiles: string[]
  themeError: unknown
  /** The theme the engine holds now */
  theme: object
}> {
  let tailwindFiles: string[] = []
  let themeError: unknown
  let registered: object
  // devup.json and every config it `extends`, read or not
  const inputs = new Set([resolve(options.devupFile)])
  try {
    const config = await loadDevupConfig(options.devupFile, inputs)
    const theme = config.theme ?? {}

    // Watched even when the theme fails, so fixing the Tailwind CSS reloads it
    tailwindFiles = tailwindCssFiles(config)
    registered = withTailwindCss(theme, config)
    compiler.registerTheme(registered)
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
    registered = {}
    compiler.registerTheme(registered)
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
  return {
    tailwindFiles,
    configFiles: [...inputs],
    themeError,
    theme: registered,
  }
}

/**
 * Write `css` to the stylesheet file at `path` unless it holds it already. The
 * CSS loaders read the shared base from disk when a file's stylesheet imports
 * it, so it must hold every style extracted so far.
 */
function writeChanged(path: string, css: string) {
  if (!existsSync(path) || readFileSync(path, 'utf-8') !== css)
    writeFileSync(path, css, 'utf-8')
}

/**
 * Whether `path` is among the files a finished compilation depended on, or
 * `undefined` while they cannot be read: Rspack throws on them while a later
 * compilation of the same compiler runs.
 */
function dependsOn(
  files: { has(path: string): boolean },
  path: string,
): boolean | undefined {
  try {
    return files.has(path)
  } catch {
    return undefined
  }
}

export const DevupUI = ({
  include = [],
  package: libPackage = '@devup-ui/react',
  extractCss = true,
  distDir: distDirOption = 'df',
  cssDir: cssDirOption,
  devupFile: devupFileOption,
  debug = false,
  singleCss = false,
  prefix,
  licenseBanner = true,
  shorthands,
  stylex,
  engine,
  atomHoist = 2,
  importAliases: userImportAliases,
}: Partial<DevupUIRsbuildPluginOptions> = {}): RsbuildPlugin => {
  const normalizedShorthands = normalizeShorthands(shorthands ?? {})
  const styleResolution = normalizeStylexOptions(stylex)
  const excludeRegex = createNodeModulesExcludeRegex(include)
  const compiler = loadCompiler(engine)
  compiler.registerShorthands(normalizedShorthands)
  compiler.setStylexStyleResolution(styleResolution)
  const stateWriter = createStateWriter((path, content, encoding) =>
    encoding ? writeFile(path, content, encoding) : writeFile(path, content),
  )

  return {
    name: PLUGIN_NAME,
    async setup(api) {
      // A build starts from its own options, not from what an earlier build
      // in this process left in the engine
      const endBuild = beginBuild(compiler)
      api.onCloseBuild?.(endBuild)
      compiler.setDebug(debug)
      compiler.setPrefix(prefix ?? null)
      // The relative options and the tsconfig belong to the Rsbuild root, not
      // to the directory a monorepo tool starts the build from
      const projectRoot = api.context.rootPath
      const distDir = resolveProjectPath(projectRoot, distDirOption)
      const cssDir =
        cssDirOption === undefined
          ? resolve(projectRoot, distDirOption, 'devup-ui')
          : resolveProjectPath(projectRoot, cssDirOption)
      const devupFile = resolveDevupFile(projectRoot, devupFileOption)
      const importAliases = mergeImportAliases(
        userImportAliases,
        readJsxImportSource(projectRoot),
      )
      compiler.setLicenseBanner(licenseBanner)

      if (!existsSync(distDir)) await mkdir(distDir, { recursive: true })
      await writeFile(join(distDir, '.gitignore'), '*', 'utf-8')
      await writeFile(
        join(distDir, 'compat.d.ts'),
        createCompatTypes(importAliases),
        'utf-8',
      )

      // `rsbuild dev` outlives a broken devup.json; every compilation reports
      // it until it loads again
      let { tailwindFiles, configFiles, themeError, theme } =
        await writeDataFiles(
          {
            package: libPackage,
            cssDir,
            devupFile,
            distDir,
            singleCss,
          },
          compiler,
          api.context.action === 'dev',
        )
      if (!extractCss) return

      // devup.json, the configs it extends and the project's Tailwind CSS
      // define the theme: read them again when one changes, is added or is
      // deleted, and compile every module again
      api.modifyRspackConfig((config) => {
        config.plugins ??= []
        config.plugins.push({
          apply(owner: {
            hooks: {
              watchRun: {
                tapPromise: (name: string, fn: () => Promise<void>) => void
              }
            }
          }) {
            let stamp: string | undefined
            owner.hooks.watchRun.tapPromise(
              'DevupUIRsbuildPlugin',
              async () => {
                const current = (
                  await Promise.all(
                    [...configFiles, ...tailwindFiles].map((file) =>
                      stat(file).then(
                        (stats) => stats.mtimeMs,
                        () => 0,
                      ),
                    ),
                  )
                ).join()
                if (stamp !== undefined && stamp !== current) {
                  ;({ tailwindFiles, configFiles, themeError, theme } =
                    await writeDataFiles(
                      {
                        package: libPackage,
                        cssDir,
                        devupFile,
                        distDir,
                        singleCss,
                      },
                      compiler,
                      true,
                    ))
                }
                stamp = current
              },
            )
          },
        })
      })

      // Per-file atom hoisting defaults to 2; 0 disables it, singleCss ignores it.
      // Before any transform, routes are imported, then the threshold is set;
      // bucket eligibility freezes at the first extraction. Late reach cannot promote
      // or rename a bucket until resetBuildState. Composes with
      // single-importer collapse (both keyed by the canonical bucket). rsbuild
      // passes the ABSOLUTE resourcePath to codeExtract, so the graph maps use
      // absolute keys (keyBy: 'absolute') and the extraction filename is
      // POSIX-normalized to match.
      const atomMode = !singleCss && Number.isFinite(atomHoist) && atomHoist > 0
      const moduleResolver = (conditions?: readonly string[]) =>
        createModuleResolver({
          cwd: projectRoot,
          toId: (path) => (atomMode ? path.replaceAll('\\', '/') : path),
          conditions,
        })
      compiler.setModuleResolver(moduleResolver())
      // Each environment resolves imports with its own `exports` conditions
      const environmentResolvers = new Map<
        string,
        ReturnType<typeof moduleResolver>
      >()
      // One discovery serves the canonical map, the routes and the warm-up, as
      // in the Vite plugin: the reservation's, over the `src` and `app`
      // directories, the closures of the entries of every environment and the
      // included packages. The graph is installed once, before the first
      // transform; the warm-up follows the latest discovery.
      let discovered:
        | { readonly graph: StaticImportGraph; readonly entries: string[] }
        | undefined
      const discover = (inventory: ReservationInventory) => {
        const installed = discovered !== undefined
        // The files the transform takes: an entry Rspack resolves into a
        // package adds no route
        const graph = reservationGraph(
          inventory,
          (path) => !excludeRegex.test(path),
        )
        discovered = {
          graph,
          entries: inventory.resolutions.entries.map((entry) => resolve(entry)),
        }
        if (!installed && atomMode)
          installAtomHoist(graph, reservationRoutes(graph, inventory))
      }
      const installAtomHoist = (graph: StaticImportGraph, routes: string[]) => {
        try {
          const root = projectRoot
          const canonicalMap = buildCanonicalMap({
            srcDir: root,
            cwd: root,
            keyBy: 'absolute',
            graph,
          })
          compiler.importCanonicalMap(canonicalMap)
          const fileReach = computeFileReach({
            srcDir: root,
            cwd: root,
            keyBy: 'absolute',
            graph,
            entries: routes,
          })
          const plan = planAtomHoist(canonicalMap, fileReach, atomHoist)
          if (plan) {
            compiler.importFileRoutes(plan.reachByBucket)
            compiler.setAtomHoist(plan.threshold)
          } else {
            console.info(
              '[devup-ui] fewer than 2 routes were detected; atom hoisting is a no-op (single-entry/SPA).',
            )
          }
        } catch (error) {
          // Best-effort; on failure atom hoisting stays off (identity).
          console.warn(
            setupWarning(
              'Rsbuild import graph',
              error,
              'Atom hoisting is off, so atoms several routes share are not moved into the shared stylesheet.',
            ),
          )
        }
      }

      /** How many times the dev server set the engine up again */
      let restructures = 0
      /**
       * The files the dev server plans from changed: set the engine up as a
       * fresh start does (reset, settings, theme, module resolver); the
       * reservation then installs the plan and reserves every file, and every
       * module is extracted again. Only the dev server's sole build resets
       * the engine.
       */
      const restructure = () => {
        if (api.context.action !== 'dev' || getBuildOwnership().running !== 1)
          return false
        compiler.resetBuildState()
        compiler.registerShorthands(normalizedShorthands)
        compiler.setStylexStyleResolution(styleResolution)
        compiler.setDebug(debug)
        compiler.setPrefix(prefix ?? null)
        compiler.setLicenseBanner(licenseBanner)
        compiler.registerTheme(theme)
        compiler.setModuleResolver(moduleResolver())
        discovered = undefined
        restructures++
        return true
      }
      const reservation = createReservation(
        {
          root: api.context.rootPath,
          package: libPackage,
          include,
          cssDir,
          singleCss,
          atomMode,
          importAliases,
          beforeReserve: discover,
          restructure,
        },
        compiler,
      )
      /** The source files each environment extracted, by path */
      const extracted = new Map<string, Set<string>>()
      /** The source directories the reservation finds files in, that exist */
      const sourceRoots = () =>
        [
          ...new Set(
            [process.cwd(), projectRoot].flatMap((base) =>
              ['src', 'app'].map((name) => resolve(base, name)),
            ),
          ),
        ].filter((directory) => existsSync(directory))
      // The entries of the Rsbuild environments, as configured
      const entryFiles = new Set<string>()
      // Extract the source files the entries reach and the transform takes, in
      // path order, the same way the transform does, so that a stylesheet
      // built on its first import already holds the styles of every one.
      // Best-effort: a stylesheet still missing styles is rebuilt by another
      // pass.
      /** Extract the source file at `file` as the transform does */
      const warm = (file: string) => {
        let extractCssDir = relative(dirname(file), cssDir).replaceAll(
          '\\',
          '/',
        )
        if (!extractCssDir.startsWith('./'))
          extractCssDir = `./${extractCssDir}`
        // Release the output at once: while it is alive, the next
        // extraction serializes its stylesheet again
        compiler
          .codeExtract(
            atomMode ? file.replaceAll('\\', '/') : file,
            readFileSync(file, 'utf-8'),
            libPackage,
            extractCssDir,
            singleCss,
            atomMode,
            !atomMode,
            importAliases,
          )
          .free()
      }
      /**
       * Extract the source files of `files` an environment extracted, in path
       * order, as its transform does
       */
      const warmAgain = (files: Iterable<string>, environment: string) => {
        // Only the ones the entries still reach: a module no compilation
        // builds again extracts nothing at a fresh start either
        // (the reservation that set the engine up again discovered them)
        const reached = new Set<string>()
        if (discovered)
          for (const file of computeReachableFiles({
            srcDir: api.context.rootPath,
            entries: [...new Set([...entryFiles, ...discovered.entries])],
            graph: discovered.graph,
          }))
            reached.add(file)
        const resolver = environmentResolvers.get(environment)
        if (resolver) compiler.setModuleResolver(resolver)
        for (const file of [...files].sort())
          try {
            if (reached.has(resolve(file))) warm(file)
          } catch {
            // The transform reports the error of a file it cannot extract
          }
      }
      const prewarm = () => {
        try {
          const root = api.context.rootPath
          for (const file of discovered
            ? computeReachableFiles({
                srcDir: root,
                entries: [...new Set([...entryFiles, ...discovered.entries])],
                graph: discovered.graph,
              })
            : [])
            warm(file)
        } catch (error) {
          // The transform also reports the error of a file it cannot extract
          console.warn(
            setupWarning(
              'Rsbuild stylesheet warm-up',
              error,
              'A stylesheet Rsbuild builds before every file it holds is extracted can miss their styles until another pass rebuilds it.',
            ),
          )
        }
      }
      api.onBeforeBuild(({ environments }) => {
        for (const { entry } of Object.values(environments)) {
          for (const request of staticEntries(entry))
            entryFiles.add(resolve(api.context.rootPath, request))
        }
        reservation.reserve()
        prewarm()
      })

      const servedCss = new Map<string, Map<string, string>>()
      /**
       * The per-file stylesheets the dev server wrote, each with the count of
       * writes up to its last one. A fresh start writes one only for a module
       * that imports it, so once no compilation depends on one (its files
       * were numbered again, or its module left the build), it goes.
       */
      const writtenSheets = new Map<string, number>()
      let sheetWrites = 0
      /**
       * The latest compilation each environment finished: the files it
       * depends on, and the count of stylesheet writes when it started
       */
      const finished = new Map<
        string,
        { files: { has(path: string): boolean }; since: number }
      >()
      const dropUnusedSheets = () => {
        // Until every environment compiled, one may still import any of them
        if (finished.size < servedCss.size) return
        const latest = [...finished.values()]
        const since = Math.min(
          ...latest.map((compilation) => compilation.since),
        )
        for (const [path, written] of writtenSheets) {
          // One written since a compilation started may be what it imports
          if (
            written > since ||
            // One still compiling may import it: kept until it finishes
            latest.some(
              (compilation) => dependsOn(compilation.files, path) !== false,
            )
          )
            continue
          writtenSheets.delete(path)
          rmSync(path, { force: true })
          // Neither built again nor checked against the sheet
          for (const served of servedCss.values()) served.delete(path)
        }
      }
      // Forget deleted source files, under the names the transform extracts
      // them under
      const removeFiles = (files: ReadonlySet<string> | undefined) => {
        for (const file of files ?? [])
          compiler.removeFile(atomMode ? file.replaceAll('\\', '/') : file)
      }
      const stylesheet = (resourcePath: string) =>
        // A file's stylesheet imports the shared base, except in atom mode,
        // where the entry code imports the base itself so that hoisted atoms
        // load once (the injected splitChunks cacheGroup, see
        // modifyRsbuildConfig, emits the base once)
        compiler.getCss(getFileNumByFilename(basename(resourcePath)), !atomMode)

      api.transform(
        {
          test: cssDir,
        },
        ({ resourcePath, environment }) => {
          const css = stylesheet(resourcePath)
          servedCss.get(environment.name)?.set(resourcePath, css)
          return css
        },
      )

      // A stylesheet module is built on its first import, which can come before
      // the modules whose styles it holds are extracted. When one was, compile
      // once more: every module is extracted by then. Keep the consumed CSS
      // across watch revisions so cached stylesheet modules are checked too.
      api.modifyRspackConfig((config, { environment }) => {
        for (const request of staticEntries(environment.entry))
          entryFiles.add(resolve(api.context.rootPath, request))
        environmentResolvers.set(
          environment.name,
          moduleResolver(esmImportConditions(config.resolve)),
        )
        config.plugins ??= []
        config.plugins.push({
          apply(compiler: Rspack.Compiler) {
            reservation.trackCompiler(environment.name, compiler)
            const served = new Map<string, string>()
            servedCss.set(environment.name, served)
            let passes = 0
            const basePath = join(cssDir, 'devup-ui.css')
            /**
             * The shared base the running compilation started with, or what
             * the dev server built it again with
             */
            let base = ''
            /** The engine set-up this compiler's modules were extracted in */
            let extractedIn = restructures
            /** The count of stylesheet writes when the compilation started */
            let started = 0
            if (api.context.action === 'dev') {
              // The stylesheets this plugin writes while a compilation runs
              // are built again in that compilation (finishMake below, or
              // its additional pass): a watcher that saw the write would
              // compile once more for nothing, and the edit would show only
              // after it. The shared base is ignored only with one
              // environment, since another one's extraction may change it
              // after this compilation built it.
              compiler.options.watchOptions = {
                ...compiler.options.watchOptions,
                ignored: ignoreToo(
                  compiler.options.watchOptions?.ignored,
                  ownSheets(cssDir, environmentResolvers.size === 1),
                ),
              }
              // A source file no compilation depends on (one nothing imports
              // yet) that comes or goes changes what the next start plans:
              // the dev server compiles again. `compiled` holds what the last
              // compilation depended on, set before the files are watched.
              let compiled: { has(path: string): boolean } = new Set<string>()
              let stopSources: (() => void) | undefined
              compiler.hooks.done?.tap(PLUGIN_NAME, (stats) => {
                compiled = stats.compilation.fileDependencies
                // A module that failed to build lost the imports it had
                if (!stats.hasErrors()) {
                  finished.set(environment.name, {
                    files: compiled,
                    since: started,
                  })
                  dropUnusedSheets()
                }
                stopSources ??= watchSourceFiles(sourceRoots(), (paths) => {
                  // While the next compilation runs, compile once more after
                  // it: it may have planned before the file came or went
                  if (
                    [...paths].some(
                      (path) => dependsOn(compiled, path) !== true,
                    )
                  )
                    compiler.watching?.invalidate()
                })
              })
              compiler.hooks.watchClose?.tap(PLUGIN_NAME, () => {
                stopSources?.()
                stopSources = undefined
              })
              // A stylesheet module kept from the last compilation was built
              // before an edit extracted new styles into it, and the shared
              // base, which a file's stylesheet `@import`s from disk, may have
              // changed since the compilation started: build them again in
              // this compilation, once every module is built (the only point
              // where Rspack rebuilds a module), so the edit's update carries
              // its styles. An additional pass would announce an update whose
              // files it deleted, and the page would reload.
              compiler.hooks.finishMake?.tapPromise(
                PLUGIN_NAME,
                async (compilation) => {
                  const current = stylesheet(basePath)
                  const baseChanged = current !== base
                  if (baseChanged) writeChanged(basePath, current)
                  await Promise.all(
                    [...compilation.modules].map((module) => {
                      const resource = (module as { resource?: unknown })
                        .resource
                      if (typeof resource !== 'string') return
                      const css = served.get(resource)
                      if (
                        !(baseChanged && resource === basePath) &&
                        (css === undefined || css === stylesheet(resource))
                      )
                        return
                      return new Promise<void>((resolve, reject) =>
                        compilation.rebuildModule(module, (error) =>
                          error ? reject(error) : resolve(),
                        ),
                      )
                    }),
                  )
                  base = current
                },
              )
            }
            compiler.hooks.run.tap(PLUGIN_NAME, () => {
              passes = 0
              reservation.reserve()
            })
            compiler.hooks.invalid.tap(PLUGIN_NAME, reservation.invalidate)
            compiler.hooks.watchRun.tap(PLUGIN_NAME, () => {
              passes = 0
              // A deleted source file is never transformed again; the
              // stylesheets it was in are checked against the sheet below
              removeFiles(compiler.removedFiles)
              reservation.reserve()
              if (extractedIn === restructures) return
              extractedIn = restructures
              // The engine starts again: every module extracts again in it,
              // and every stylesheet is built again. The modules extract
              // first, in path order, so that a stylesheet Rspack builds
              // before them already holds every style
              const files = extracted.get(environment.name) ?? new Set()
              for (const file of files)
                if (!existsSync(file)) files.delete(file)
              warmAgain(files, environment.name)
              compiler.modifiedFiles = new Set([
                ...(compiler.modifiedFiles ?? []),
                ...files,
                ...served.keys(),
              ])
            })
            compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
              started = sheetWrites
              if (themeError !== undefined)
                compilation.errors.push(
                  new compiler.rspack.WebpackError(
                    `[devup-ui] ${themeError instanceof Error ? themeError.message : String(themeError)}`,
                  ),
                )
              base = stylesheet(basePath)
              writeChanged(basePath, base)
              let stale: string[] = []
              compilation.hooks.finishModules.tap(PLUGIN_NAME, () => {
                const changed = new Set(
                  [...served]
                    .filter(([path, css]) => stylesheet(path) !== css)
                    .map(([path]) => path),
                )
                // A file's stylesheet `@import`s the shared base, which the CSS
                // loaders read from disk without passing through this plugin
                if (stylesheet(basePath) !== base) changed.add(basePath)
                stale = [...changed]
              })
              // The next pass writes the build; this one writes none of its files
              compilation.hooks.processAssets.tap(
                {
                  name: PLUGIN_NAME,
                  stage:
                    compiler.rspack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
                },
                () => {
                  if (stale.length === 0 || passes > 0) return
                  for (const name of Object.keys(compilation.assets))
                    compilation.deleteAsset(name)
                },
              )
              compilation.hooks.needAdditionalPass.tap(PLUGIN_NAME, () => {
                if (stale.length === 0 || passes > 0) return false
                passes += 1
                for (const path of stale)
                  writeFileSync(path, stylesheet(path), 'utf-8')
                compiler.modifiedFiles = new Set([
                  ...(compiler.modifiedFiles ?? []),
                  ...stale,
                ])
                return true
              })
            })
          },
        })
      })

      api.modifyRsbuildConfig((config) => {
        const theme = compiler.getDefaultTheme()
        if (theme) {
          config.source ??= {}
          config.source.define = {
            'process.env.DEVUP_UI_DEFAULT_THEME': JSON.stringify(
              compiler.getDefaultTheme(),
            ),
            ...config.source.define,
          }
        }
        if (atomMode) {
          // Emit the shared base devup-ui.css (hoisted atoms) as ONE chunk
          // instead of rspack's default per-entry inlining, so hoisting actually
          // deduplicates across MPA entries. Composed (not overwritten) with any
          // user `tools.rspack`.
          config.tools ??= {}
          const prev = config.tools.rspack
          const addSharedCssGroup = (rspackConfig: {
            optimization?: {
              splitChunks?:
                false | { cacheGroups?: Record<string, unknown> } | undefined
            }
          }) => {
            rspackConfig.optimization ??= {}
            // No splitChunks config yet still gets the group (rspack fills
            // in its defaults around it); `false` turns chunk splitting off
            // on purpose, so the base CSS stays in each entry.
            const sc = (rspackConfig.optimization.splitChunks ??= {})
            if (sc) {
              sc.cacheGroups ??= {}
              sc.cacheGroups['devupUiShared'] = {
                type: 'css/mini-extract',
                name: 'devup-ui-shared',
                test: /[\\/]devup-ui\.css$/,
                chunks: 'all',
                enforce: true,
              }
            }
          }
          config.tools.rspack = Array.isArray(prev)
            ? [...prev, addSharedCssGroup]
            : prev != null
              ? [prev, addSharedCssGroup]
              : addSharedCssGroup
        }
        return config
      })

      const extractModule: TransformHandler = async ({
        code,
        resourcePath,
        addDependency,
        addMissingDependency,
        environment,
      }) => {
        if (excludeRegex.test(resourcePath)) return code
        let files = extracted.get(environment.name)
        if (!files) extracted.set(environment.name, (files = new Set()))
        files.add(resourcePath)
        for (const file of tailwindFiles) addDependency(file)
        for (const file of configFiles)
          if (existsSync(file)) addDependency(file)
          else addMissingDependency(file)
        // The stylesheet import is emitted relative to the importing file, as
        // in the next/webpack/vite loaders. An absolute cssDir would bake this
        // checkout's path into the emitted module, so byte-identical sources
        // in two checkouts (git worktrees, a CI matrix, sibling clones) would
        // produce different output and any content-addressed or relocated
        // build cache would serve the wrong checkout's stylesheet.
        //
        // Atom mode additionally mirrors vite: the entry CODE imports the
        // shared base (import_main_css_in_code=true) so rspack emits
        // devup-ui.css once and links it from every entry (hoisted atoms
        // shared, not inlined), and the extraction filename is
        // POSIX-normalized to match the absolute-keyed canonical map /
        // FILE_ROUTES.
        let extractCssDir = relative(dirname(resourcePath), cssDir).replaceAll(
          '\\',
          '/',
        )
        if (!extractCssDir.startsWith('./'))
          extractCssDir = `./${extractCssDir}`
        const extractName = atomMode
          ? resourcePath.replaceAll('\\', '/')
          : resourcePath
        const environmentResolver = environmentResolvers.get(environment.name)
        if (environmentResolver) compiler.setModuleResolver(environmentResolver)
        // Read the getters and release the output: while it is alive, the
        // next extraction serializes its stylesheet again
        const {
          code: retCode,
          map,
          cssFile,
          updatedBaseStyle,
          dependencies = [],
        } = (() => {
          using output = compiler.codeExtract(
            extractName,
            code,
            libPackage,
            extractCssDir,
            singleCss,
            atomMode,
            !atomMode,
            importAliases,
          )
          return {
            code: output.code,
            map: output.map,
            cssFile: output.cssFile,
            updatedBaseStyle: output.updatedBaseStyle,
            dependencies: output.dependencies,
          }
        })()
        for (const dependency of dependencies) addDependency(dependency)
        const promises: Promise<void>[] = []
        if (updatedBaseStyle) {
          // update base style
          promises.push(
            stateWriter.write(
              join(cssDir, 'devup-ui.css'),
              compiler.getCss(null, false),
              'utf-8',
            ),
          )
        }

        if (cssFile) {
          if (api.context.action === 'dev')
            writtenSheets.set(join(cssDir, basename(cssFile)), ++sheetWrites)
          promises.push(
            stateWriter.write(
              join(cssDir, basename(cssFile)),
              stylesheet(cssFile),
              'utf-8',
            ),
          )
        }
        await Promise.all(promises)
        return {
          code: retCode,
          map,
        }
      }
      api.transform({ test: SOURCE_FILE_REGEX }, extractModule)
      // MDX compiles to JavaScript in a normal-phase loader such as
      // `@mdx-js/loader`: a `post` transform extracts what it compiled.
      api.transform({ test: /\.mdx$/i, order: 'post' }, extractModule)
    },
  }
}
