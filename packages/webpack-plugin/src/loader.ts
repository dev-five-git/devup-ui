import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'

import {
  createModuleResolver,
  createStateWriter,
  type DevupCompiler,
  type DevupCompilerOutput,
  type DevupEngine,
  esmImportConditions,
  getBuildOwnership,
  getFileNumByFilename,
  loadCompiler,
  markerLedgerOf,
  markerLikeTokens,
  type MarkerTransform,
  type UnscannedCause,
  unscannedCause,
} from '@devup-ui/plugin-utils'
import type { LoaderContext, RawLoaderDefinitionFunction } from 'webpack'

import { spoilCarry } from './carry'
import { MARKER_BUILD_INFO } from './component-markers'
import { extractionKey, type WarmedOutput, warmedOutputs } from './warmed'

export interface DevupUILoaderOptions {
  readonly engine?: DevupEngine
  /** The project root extraction ids are relative to; the cwd when absent */
  readonly root?: string
  package: string
  cssDir: string
  sheetFile: string
  classMapFile: string
  fileMapFile: string
  watch: boolean
  /**
   * Whether Rspack runs the loader: its watch builds a stylesheet again only
   * when its file changes, so the loader touches it on every extraction
   */
  rspack?: boolean
  singleCss: boolean
  importAliases?: Record<string, string | null>
}

function toLoaderError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

type LoaderSourceMap = Exclude<
  Parameters<LoaderContext<DevupUILoaderOptions>['callback']>[2],
  string | undefined
>

function parseSourceMap(sourceMap: string | undefined): LoaderSourceMap {
  if (!sourceMap) return null

  return JSON.parse(sourceMap)
}

const stateWriter = createStateWriter((path, content, encoding) =>
  encoding ? writeFile(path, content, encoding) : writeFile(path, content),
)
/** What each compiler state file was last written with */
const writtenState = new Map<string, string>()

/**
 * Write a compiler state file unless this process last wrote it with the same
 * content. Every module depends on the state files in an Rspack watch, so
 * rewriting an unchanged one compiles every module again: Rspack's watcher
 * reports any write made during a compilation, and the compilation it starts
 * would write them once more, without end.
 */
function writeState(path: string, content: string): Promise<void> {
  if (writtenState.get(path) === content && existsSync(path))
    return Promise.resolve()
  writtenState.set(path, content)
  return stateWriter.write(path, content)
}

/**
 * What the loader writes to the stylesheet file of an extraction: its CSS in a
 * one-shot build (`null`). A watch builds the stylesheet modules from the
 * engine, so their files only have to exist for the import to resolve. Rspack
 * builds a module again only when its file changes, so it is touched. Webpack
 * builds every stylesheet module on each compilation and rebuilds a stale one
 * before it ends (see `reconcileWatchCss`), so the file is written only when
 * missing (`undefined` otherwise): rewriting it would make webpack's watcher
 * compile every compiler that imports it once more.
 */
function stylesheetFile(
  path: string,
  watch: boolean,
  rspack: boolean,
): string | null | undefined {
  if (!watch) return null
  if (rspack) return `/* ${basename(path)} ${Date.now()} */`
  return existsSync(path) ? undefined : `/* ${basename(path)} */`
}

const moduleResolvers = new Map<
  string,
  ReturnType<typeof createModuleResolver>
>()

/**
 * Resolve imports to the root-relative ids this loader extracts files under,
 * with the `exports` conditions the bundler resolves the same imports with
 */
function setRootModuleResolver(
  compiler: Pick<DevupCompiler, 'setModuleResolver'>,
  root: string,
  conditions: readonly string[] | undefined,
): void {
  const key = JSON.stringify([root, conditions ?? null])
  let moduleResolver = moduleResolvers.get(key)
  if (!moduleResolver) {
    moduleResolver = createModuleResolver({
      cwd: root,
      conditions,
      toId: (path) => relative(root, path).replaceAll('\\', '/'),
    })
    moduleResolvers.set(key, moduleResolver)
  }
  compiler.setModuleResolver(moduleResolver)
}

/**
 * Tell the build's marker ledger which component-selector markers the module
 * gives and selects, and, for one that selects any, why the start-of-build
 * scan may have missed it
 */
function reportMarkers(
  context: LoaderContext<DevupUILoaderOptions>,
  id: string,
  input: string,
  output: Pick<DevupCompilerOutput, 'givenMarkers' | 'selectedMarkers'>,
): void {
  const owner = context._compiler
  const ledger = markerLedgerOf(owner?.root ?? owner)
  if (!ledger) return
  const selectedMarkers = output.selectedMarkers
  const transform: MarkerTransform = {
    id,
    // Of the code, the ledger reads only the tokens written like a marker
    input: [...markerLikeTokens(input)].join(' '),
    givenMarkers: [...output.givenMarkers],
    selectedMarkers: [...selectedMarkers],
    cause: selectedMarkers.length ? markerCause(context, id, input) : undefined,
  }
  ledger.record(transform)
  // A build that restores the module from webpack's cache runs no loader for
  // it; the plugin reads the report from the module instead
  const buildInfo = context._module?.buildInfo
  if (buildInfo) buildInfo[MARKER_BUILD_INFO] = transform
}

function markerCause(
  context: LoaderContext<DevupUILoaderOptions>,
  id: string,
  input: string,
): UnscannedCause {
  const graph = context._compilation?.moduleGraph
  const module = context._module
  if (
    graph &&
    module &&
    [...graph.getIncomingConnections(module)].some((connection) =>
      connection.dependency?.type.includes('context'),
    )
  )
    return 'context-module'
  let onDisk: string | undefined
  try {
    onDisk = readFileSync(context.resourcePath, 'utf-8')
  } catch {
    onDisk = undefined
  }
  return unscannedCause(id, input, onDisk)
}

/** What the loader passes on and writes of one extraction */
type Snapshot = Pick<
  DevupCompilerOutput,
  'code' | 'css' | 'map' | 'cssFile' | 'updatedBaseStyle' | 'dependencies'
>

interface ExtractInput {
  readonly relativePath: string
  readonly input: string
  readonly libPackage: string
  readonly relCssDir: string
  readonly singleCss: boolean
  readonly importAliases: Record<string, string | null>
  readonly root: string
  readonly conditions: string[] | undefined
  readonly watch: boolean
  /** Whether webpack asks the loaders for source maps */
  readonly sourceMap: boolean
}

function extract(
  context: LoaderContext<DevupUILoaderOptions>,
  compiler: DevupCompiler,
  {
    relativePath,
    input,
    libPackage,
    relCssDir,
    singleCss,
    importAliases,
    root,
    conditions,
    watch,
    sourceMap,
  }: ExtractInput,
): Snapshot {
  setRootModuleResolver(compiler, root, conditions)
  const output: DevupCompilerOutput = (
    sourceMap ? compiler.codeExtract : compiler.codeExtractWithoutSourceMap
  )(
    relativePath,
    input,
    libPackage,
    relCssDir,
    singleCss,
    false,
    true,
    importAliases,
  )
  try {
    reportMarkers(context, relativePath, input, output)
    const cssFile = output.cssFile
    // The engine no longer holds what the build prepared alone: the next
    // build cannot take it over
    if (!watch && (cssFile || output.updatedBaseStyle)) spoilCarry(compiler)
    return {
      code: output.code,
      // The engine serializes the CSS only when it is read; watch mode
      // never writes it
      css: cssFile && !watch ? output.css : undefined,
      map: output.map,
      cssFile,
      updatedBaseStyle: output.updatedBaseStyle,
      dependencies: output.dependencies,
    }
  } finally {
    output.free()
  }
}

/**
 * The output the warm-up extracted the same source and inputs into. The
 * engine holds its styles already, so extracting it again would change
 * nothing: the stylesheet is read as it stands.
 */
function fromWarmUp(
  context: LoaderContext<DevupUILoaderOptions>,
  compiler: DevupCompiler,
  relativePath: string,
  input: string,
  warmed: WarmedOutput,
  sourceMap: boolean,
): Snapshot {
  reportMarkers(context, relativePath, input, {
    givenMarkers: [...warmed.givenMarkers],
    selectedMarkers: [...warmed.selectedMarkers],
  })
  return {
    code: warmed.code,
    css: warmed.cssFile
      ? compiler.getCss(getFileNumByFilename(warmed.cssFile), true)
      : undefined,
    map: sourceMap ? warmed.map : undefined,
    cssFile: warmed.cssFile,
    updatedBaseStyle: false,
    dependencies: [...warmed.dependencies],
  }
}

const devupUILoader: RawLoaderDefinitionFunction<DevupUILoaderOptions> =
  function (source) {
    const {
      watch,
      package: libPackage,
      cssDir,
      sheetFile,
      classMapFile,
      fileMapFile,
      singleCss,
      engine,
      rspack = false,
      root = process.cwd(),
      importAliases = {},
    } = this.getOptions()
    const callback = this.async()
    const id = this.resourcePath

    // Webpack builds the stylesheet modules on every compilation, and the
    // state files restore what the modules its cache keeps extracted to: no
    // module depends on them
    if (watch && rspack) {
      this.addDependency(sheetFile)
      this.addDependency(classMapFile)
      this.addDependency(fileMapFile)
    }

    try {
      const compiler = loadCompiler(engine)
      let relCssDir = relative(dirname(id), cssDir).replaceAll('\\', '/')

      // POSIX-normalize so the engine's bucket key matches the canonical map /
      // FILE_ROUTES keys (built with forward slashes by plugin-utils). Without
      // this, single-importer collapse and atom hoisting silently no-op on
      // Windows. No-op on POSIX.
      const relativePath = relative(root, id).replaceAll('\\', '/')

      if (!relCssDir.startsWith('./')) relCssDir = `./${relCssDir}`
      const conditions = esmImportConditions(this._compiler?.options.resolve)
      const input = source.toString()
      // Webpack sets it from `devtool`; a build that wants no map gets none
      const wantsMap = this.sourceMap !== false
      // Another build sharing the engine may have extracted the file since
      const warmed =
        watch || getBuildOwnership().running > 1
          ? undefined
          : warmedOutputs(compiler).get(relativePath)
      const snapshot =
        warmed?.source === input &&
        warmed.key ===
          extractionKey(
            libPackage,
            relCssDir,
            singleCss,
            importAliases,
            root,
            conditions,
          )
          ? fromWarmUp(this, compiler, relativePath, input, warmed, wantsMap)
          : extract(this, compiler, {
              relativePath,
              input,
              libPackage,
              relCssDir,
              singleCss,
              importAliases,
              root,
              conditions,
              watch,
              sourceMap: wantsMap,
            })
      const {
        code,
        css = '',
        map,
        cssFile,
        updatedBaseStyle,
        dependencies,
      } = snapshot
      for (const dependency of dependencies) {
        this.addDependency(resolve(root, dependency))
      }
      const sourceMap = parseSourceMap(map)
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
        const cssPath = join(cssDir, basename(cssFile))
        const stylesheet = stylesheetFile(cssPath, watch, rspack)
        if (stylesheet !== undefined)
          promises.push(stateWriter.write(cssPath, stylesheet ?? css))
        if (watch) {
          promises.push(
            writeState(sheetFile, compiler.exportSheet()),
            writeState(classMapFile, compiler.exportClassMap()),
            writeState(fileMapFile, compiler.exportFileMap()),
          )
        }
      }
      Promise.all(promises).then(
        () => callback(null, code, sourceMap),
        (error) => callback(toLoaderError(error)),
      )
    } catch (error) {
      callback(toLoaderError(error))
    }
    return
  }
export default devupUILoader
