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
  createSharedSlotReservation,
  createThemeInterfaceArgs,
  type CustomShorthands,
  type DevupUIBasePluginOptions,
  extractedNeedles,
  getFileNumByFilename,
  type ImportAliases,
  loadCompiler,
  loadDevupConfig,
  mergeImportAliases,
  normalizeShorthands,
  normalizeStylexOptions,
  readJsxImportSource,
  resolveDevupFile,
  resolveProjectPath,
  seedFileNumbers,
  setupWarning,
  SOURCE_FILE_REGEX,
  tailwindCssFiles,
  withTailwindCss,
} from '@devup-ui/plugin-utils'

import type {
  BuildContext,
  DevupUIRollupPlugin,
  InputOptionsLike,
} from './types'

/** The stylesheets the extractor imports: `devup-ui.css`, `devup-ui-3.css` */
const DEVUP_CSS_FILE_RE = /^devup-ui(-\d+)?\.css$/

/**
 * MDX documents, extracted by a `post` transform: the extractor reads what an
 * MDX plugin such as `@mdx-js/rollup` compiled them to, never raw MDX
 */
const MDX_FILE_RE = /\.mdx$/i

/**
 * The id a stylesheet import resolves to: virtual, so no other plugin loads it
 * as CSS, and without a `.css` extension, so Rolldown does not either. The
 * stylesheets are emitted as assets once every module is extracted.
 */
const SHEET_ID_PREFIX = '\0devup-ui-sheet:'

/** The license banner every stylesheet starts with, unless it is turned off */
const BANNER_RE = /^\/\*! devup-ui [^*]*\*\//

/** Where `@devup-ui/react` reads the default theme the build defines */
const DEFAULT_THEME_RE = /\bprocess\.env\.DEVUP_UI_DEFAULT_THEME\b/g
const DEFAULT_THEME_WIDTH = 'process.env.DEVUP_UI_DEFAULT_THEME'.length

/** The key of the module meta that records the theme a module compiled with */
const META_KEY = 'devup-ui'

const SOURCE_DIRS = ['src', 'app']

export interface DevupUIRollupPluginOptions extends Pick<
  DevupUIBasePluginOptions,
  'engine' | 'licenseBanner' | 'stylex'
> {
  package: string
  /**
   * The project directory the relative options, `devup.json`, `tsconfig.json`
   * and the `src` and `app` source roots are read from. Defaults to
   * Rolldown's `cwd` option, else the working directory.
   */
  root: string
  cssDir: string
  devupFile: string
  distDir: string
  /**
   * Compile Devup UI and emit its stylesheets. `false` is library mode: the
   * code keeps its Devup UI imports, to be compiled by the application that
   * uses it, and only the theme types are generated.
   */
  extractCss: boolean
  debug: boolean
  /** Packages in `node_modules` whose Devup UI code is compiled as well */
  include: string[]
  /**
   * Emit every style in one `devup-ui.css`. Otherwise `devup-ui.css` holds the
   * shared styles and each chunk gets a stylesheet named after it with the
   * styles of its modules.
   */
  singleCss: boolean
  prefix?: string
  shorthands?: CustomShorthands
  /**
   * Import aliases for redirecting imports from other CSS-in-JS libraries
   * Merged with defaults: @emotion/styled, styled-components, @vanilla-extract/css
   * Set to `false` to disable specific aliases
   */
  importAliases?: ImportAliases
}

/** Module ids are compiled under their POSIX path, as in the Vite plugin */
function toId(path: string): string {
  return path.replaceAll('\\', '/')
}

/** The stylesheet directory as the extractor writes it into `file`'s imports */
function cssImportDir(file: string, cssDir: string): string {
  const path = relative(dirname(file), cssDir).replaceAll('\\', '/')
  return path.startsWith('./') ? path : `./${path}`
}

/** The id of stylesheet `fileName` (`devup-ui-3.css`): `\0devup-ui-sheet:devup-ui-3` */
function sheetId(fileName: string): string {
  return `${SHEET_ID_PREFIX}${fileName.slice(0, -'.css'.length)}`
}

/** The file number of a stylesheet id; `null` for the shared sheet */
function sheetNumber(id: string): number | null | undefined {
  if (!id.startsWith(SHEET_ID_PREFIX)) return undefined
  return getFileNumByFilename(`${id.slice(SHEET_ID_PREFIX.length)}.css`)
}

/**
 * The numbers of the stylesheets a chunk's modules import, in order. A module
 * no chunk holds (Rolldown inlines a module of constants into its importers,
 * and either bundler drops one nothing reads) still had its styles extracted:
 * they go with the chunks that import it.
 */
export function chunkSheets(
  moduleIds: readonly string[],
  chunked: ReadonlySet<string>,
  getModuleInfo: (
    id: string,
  ) => { readonly importedIds: readonly string[] } | null | undefined,
): number[] {
  const numbers = new Set<number>()
  const seen = new Set(moduleIds)
  const pending = [...moduleIds]
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    for (const imported of getModuleInfo(id)?.importedIds ?? []) {
      const number = sheetNumber(imported)
      if (typeof number === 'number') numbers.add(number)
      else if (
        number === undefined &&
        !chunked.has(imported) &&
        !seen.has(imported)
      ) {
        seen.add(imported)
        pending.push(imported)
      }
    }
  }
  return [...numbers].sort((a, b) => a - b)
}

/** The entry files of Rollup's `input` option */
function inputEntries(input: InputOptionsLike['input']): string[] {
  if (input === undefined) return []
  if (typeof input === 'string') return [input]
  if (Array.isArray(input)) return [...input]
  return Object.values(input)
}

/**
 * `sheets` as one stylesheet, which starts with the license banner once rather
 * than once for each of them
 */
export function joinSheets(sheets: readonly string[]): string {
  const banner = BANNER_RE.exec(sheets[0] ?? '')?.[0] ?? ''
  return banner + sheets.map((sheet) => sheet.replace(BANNER_RE, '')).join('')
}

/**
 * `code` with `process.env.DEVUP_UI_DEFAULT_THEME` replaced by the default
 * theme, which Vite and Webpack define. Rollup has no `define`, and a browser
 * has no `process`. The value is padded to the width of the expression, so no
 * line or column moves and the module's source map stays valid.
 */
export function defineDefaultTheme(
  code: string,
  theme: string | undefined,
): string {
  const value = theme === undefined ? 'undefined' : JSON.stringify(theme)
  const padding = ' '.repeat(
    Math.max(0, DEFAULT_THEME_WIDTH - value.length - 2),
  )
  return code.replace(DEFAULT_THEME_RE, `(${value}${padding})`)
}

/** The theme generation a module recorded in its meta, if any */
function compiledGeneration(
  meta: Readonly<Record<string, unknown>>,
): number | undefined {
  const entry = meta[META_KEY]
  return typeof entry === 'object' &&
    entry !== null &&
    'generation' in entry &&
    typeof entry.generation === 'number'
    ? entry.generation
    : undefined
}

/**
 * The Devup UI plugin for Rollup, Rolldown and tsdown. Pass it to `plugins`;
 * it is an array (the extraction plugin and the one that extracts compiled
 * MDX), which all three flatten.
 */
export function DevupUI({
  package: libPackage = '@devup-ui/react',
  root: rootOption,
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
  importAliases: userImportAliases,
}: Partial<DevupUIRollupPluginOptions> = {}): DevupUIRollupPlugin[] {
  const normalizedShorthands = normalizeShorthands(shorthands ?? {})
  const styleResolution = normalizeStylexOptions(stylex)
  const excludeRegex = createNodeModulesExcludeRegex(include)
  const compiler = loadCompiler(engine)
  const slots = createSharedSlotReservation(compiler)
  const markers = createChunkMarkers()

  /** The paths of the project at `projectRoot`, and the aliases its tsconfig adds */
  const locateProject = (projectRoot: string) => ({
    root: projectRoot,
    distDir: resolveProjectPath(projectRoot, distDirOption),
    cssDir:
      cssDirOption === undefined
        ? resolve(projectRoot, distDirOption, 'devup-ui')
        : resolveProjectPath(projectRoot, cssDirOption),
    devupFile: resolveDevupFile(projectRoot, devupFileOption),
    importAliases: mergeImportAliases(
      userImportAliases,
      readJsxImportSource(projectRoot),
    ),
  })
  let { root, distDir, cssDir, devupFile, importAliases } = locateProject(
    resolve(rootOption ?? process.cwd()),
  )
  function locate(projectRoot: string) {
    ;({ root, distDir, cssDir, devupFile, importAliases } =
      locateProject(projectRoot))
  }

  /** Ends the build this plugin started; set while one runs */
  let endBuild: (() => void) | undefined
  let watching = false
  /** devup.json and every config it `extends`, read or not */
  let configFiles: string[] = []
  /** The files the project's Tailwind CSS is read from */
  let tailwindFiles: string[] = []
  /** Changes whenever the theme is loaded again */
  let generation = 0

  function release() {
    endBuild?.()
    endBuild = undefined
  }

  const isConfigFile = (file: string) =>
    configFiles.some((config) => resolve(config) === resolve(file))
  const isTailwindFile = (file: string) =>
    tailwindFiles.some((tailwind) => resolve(tailwind) === resolve(file))
  const sourceRoots = () =>
    SOURCE_DIRS.map((dir) => resolve(root, dir)).filter((dir) =>
      existsSync(dir),
    )

  /**
   * Load devup.json into the engine and write the theme types. A one-shot
   * build fails on a theme it cannot load or register: an empty theme would
   * ship unstyled output. A watcher keeps running, since devup.json may be
   * mid-edit, and reports the error until it is fixed.
   */
  async function refreshConfig() {
    const inputs = new Set([resolve(devupFile)])
    try {
      const config = await loadDevupConfig(devupFile, inputs)
      compiler.registerTheme(withTailwindCss(config.theme ?? {}, config, root))
      tailwindFiles = tailwindCssFiles(config, root)
      // Written even when empty, so tokens removed from the theme leave no
      // stale declarations behind.
      await writeFile(
        join(distDir, 'theme.d.ts'),
        compiler.getThemeInterface(...createThemeInterfaceArgs(libPackage)),
        'utf-8',
      )
    } catch (error) {
      if (!watching) throw error
      console.error(error)
      compiler.registerTheme({})
    } finally {
      configFiles = [...inputs]
      generation++
    }
  }

  /** Start a build: configure the engine, write the types, load the theme */
  async function start(context: BuildContext, options: InputOptionsLike) {
    // A build starts from its own options, not from what an earlier build in
    // this process left in the engine
    endBuild = beginBuild(compiler)
    locate(
      rootOption === undefined && options.cwd !== undefined
        ? resolve(options.cwd)
        : root,
    )
    compiler.registerShorthands(normalizedShorthands)
    compiler.setStylexStyleResolution(styleResolution)
    compiler.setDebug(debug)
    compiler.setPrefix(prefix ?? null)
    compiler.setLicenseBanner(licenseBanner)
    compiler.setModuleResolver(createModuleResolver({ cwd: root, toId }))
    if (!existsSync(distDir)) await mkdir(distDir, { recursive: true })
    await writeFile(join(distDir, '.gitignore'), '*', 'utf-8')
    await writeFile(
      join(distDir, 'compat.d.ts'),
      createCompatTypes(importAliases),
      'utf-8',
    )
    await refreshConfig()
    markers.reset()
    if (!extractCss) return
    try {
      // Numbers come from the sorted paths of every file the build can
      // extract, not from the order the bundler transforms them in
      seedFileNumbers(
        compiler,
        collectNumberedFiles({
          roots: sourceRoots(),
          include,
          cwd: root,
          needles: extractedNeedles(libPackage, importAliases),
          importAliases,
          toId,
        }),
      )
    } catch (error) {
      // Best-effort; on failure numbering falls back to arrival order.
      context.warn(
        setupWarning(
          'Rollup file numbering',
          error,
          'Stylesheet file numbers follow the order the bundler transforms files in, so they can differ between builds of the same source.',
        ),
      )
    }
  }

  /**
   * Reserve the class names of every file the build can reach before any is
   * transformed, so they do not depend on the order of the transforms
   */
  function reserve(context: BuildContext, entries: readonly string[]) {
    slots.invalidate()
    slots.reserve(
      {
        roots: sourceRoots(),
        entries: entries.map((request) => ({ request, context: root })),
        include,
        cwd: root,
        tsconfigPath: resolve(root, 'tsconfig.json'),
        package: libPackage,
        importAliases,
        toId,
      },
      {
        singleCss,
        importMainCssInCode: true,
        importMainCssInCss: false,
        cssDir: ({ physicalPath }) => cssImportDir(physicalPath, cssDir),
      },
    )
    markers.scanned(slots.markerSelections, slots.reservedIds)
    for (const dependency of slots.dependencies)
      context.addWatchFile(dependency)
  }

  /** Extract module `id`, and define the default theme it reads */
  function transformModule(context: BuildContext, code: string, id: string) {
    if (!extractCss || id.startsWith('\0')) return null
    const file = id.split('?')[0]
    let result = code
    let map: string | null = null
    if (!excludeRegex.test(file)) {
      using output = compiler.codeExtract(
        toId(file),
        code,
        libPackage,
        cssImportDir(file, cssDir),
        singleCss,
        true,
        false,
        importAliases,
      )
      markers.record(file, code, output)
      for (const dependency of output.dependencies ?? [])
        context.addWatchFile(dependency)
      result = output.code
      map = output.map ?? null
    }
    result = defineDefaultTheme(result, compiler.getDefaultTheme())
    if (result === code) return null
    return { code: result, map, meta: { [META_KEY]: { generation } } }
  }

  const plugin: DevupUIRollupPlugin = {
    name: 'devup-ui',
    async buildStart(options) {
      watching = this.meta.watchMode
      // A watch rebuild keeps the engine, which holds the styles of the
      // modules the bundler serves from its cache
      if (!endBuild) await start(this, options)
      if (extractCss) reserve(this, inputEntries(options.input))
      for (const file of [...configFiles, ...tailwindFiles])
        if (existsSync(file)) this.addWatchFile(file)
    },
    resolveId: {
      order: 'pre',
      handler(source, importer) {
        const fileName = basename(source.split('?')[0])
        if (!DEVUP_CSS_FILE_RE.test(fileName)) return null
        const path = importer
          ? resolve(dirname(importer), source.split('?')[0])
          : resolve(source.split('?')[0])
        return path === resolve(cssDir, fileName) ? sheetId(fileName) : null
      },
    },
    load(id) {
      // An empty module without side effects: the stylesheets are emitted as
      // assets once every module is extracted, and nothing of the import is
      // left in the output
      return id.startsWith(SHEET_ID_PREFIX)
        ? { code: '', moduleSideEffects: false }
        : null
    },
    transform: {
      order: 'pre',
      async handler(code, id) {
        if (MDX_FILE_RE.test(id.split('?')[0])) return null
        if (!SOURCE_FILE_REGEX.test(id.split('?')[0].toLowerCase())) return null
        return transformModule(this, code, id)
      },
    },
    // Rollup's watch mode serves unchanged modules from its cache: compile
    // them again when the theme changed since
    shouldTransformCachedModule({ meta }) {
      const compiled = compiledGeneration(meta)
      return compiled !== undefined && compiled !== generation
    },
    async watchChange(id, { event }) {
      if (event === 'delete') compiler.removeFile(toId(id.split('?')[0]))
      if (isConfigFile(id) || (isTailwindFile(id) && existsSync(id)))
        await refreshConfig()
    },
    renderChunk(code, chunk) {
      // A one-shot build drops the component-selector markers no module
      // selects; a watcher keeps them, as later modules may select them
      if (!extractCss || watching) return null
      return markers.renderChunk(code, chunk, this)
    },
    generateBundle(_options, bundle) {
      if (!extractCss) return
      this.emitFile({
        type: 'asset',
        name: 'devup-ui.css',
        source: compiler.getCss(null, false),
      })
      if (singleCss) return
      const chunks = Object.values(bundle).flatMap((output) =>
        output.type === 'chunk' ? [output] : [],
      )
      const chunked = new Set(chunks.flatMap((chunk) => chunk.moduleIds))
      for (const output of chunks) {
        const numbers = chunkSheets(output.moduleIds, chunked, (id) =>
          this.getModuleInfo(id),
        )
        if (!numbers.length) continue
        this.emitFile({
          type: 'asset',
          name: `${output.name}.css`,
          source: joinSheets(
            numbers.map((number) => compiler.getCss(number, false)),
          ),
        })
      }
    },
    buildEnd(error) {
      if (error && !watching) release()
    },
    closeBundle() {
      // Rollup closes the bundle of every watch rebuild; the watcher's build
      // ends when the watcher closes
      if (!watching) release()
    },
    closeWatcher() {
      release()
    },
  }
  // An MDX plugin compiles in the normal phase; this one runs after it.
  const mdxPlugin: DevupUIRollupPlugin = {
    name: 'devup-ui:mdx',
    transform: {
      order: 'post',
      async handler(code, id) {
        if (!MDX_FILE_RE.test(id.split('?')[0])) return null
        return transformModule(this, code, id)
      },
    },
  }
  return [plugin, mdxPlugin]
}
