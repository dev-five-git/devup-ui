import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'

import {
  createStateWriter,
  type DevupCompiler,
  type DevupEngine,
  tailwindCssFiles,
  withTailwindCss,
} from '@devup-ui/plugin-utils'
import type { LoaderContext } from 'webpack'

import { takeExtractOutput } from './coordinator'
import { parseSourceMap, sourceFilePath, toLoaderError } from './loader-shared'
import { loadWasm } from './wasm'

/**
 * The loader's work when it extracts in its own process. Kept out of the
 * loader entry: Turbopack's loader workers only talk to the coordinator, and
 * each of them would otherwise load the engine glue and `plugin-utils` at
 * startup for nothing.
 */

/** Options of a loader that extracts in its own process. */
export interface DevupUIStandaloneLoaderOptions {
  engine?: DevupEngine
  package: string
  cssDir: string
  sheetFile: string
  classMapFile: string
  fileMapFile: string
  themeFile: string
  /** Every file the theme is read from (devup.json, its extends, Tailwind CSS) */
  themeFiles?: string[]
  watch: boolean
  singleCss: boolean
  coordinatorPortFile?: undefined
  theme?: object
  defaultSheet: object
  defaultClassMap: object
  defaultFileMap: object
  importAliases?: Record<string, string | null>
}

const stateWriter = createStateWriter((path, content, encoding) =>
  encoding ? writeFile(path, content, encoding) : writeFile(path, content),
)

let initializedCompilers = new WeakSet<DevupCompiler>()

/** What the standalone path uses of the loader context. */
type StandaloneContext = Pick<
  LoaderContext<unknown>,
  'addDependency' | 'resourcePath'
>

export function runStandaloneLoader(
  context: StandaloneContext,
  source: string | Buffer,
  options: DevupUIStandaloneLoaderOptions,
  callback: ReturnType<LoaderContext<unknown>['async']>,
): void {
  const {
    watch,
    engine,
    package: libPackage,
    cssDir,
    sheetFile,
    classMapFile,
    fileMapFile,
    themeFile,
    singleCss,
    theme,
    defaultClassMap,
    defaultFileMap,
    defaultSheet,
    importAliases = {},
  } = options

  try {
    const compiler = loadWasm(engine)
    const {
      codeExtract,
      exportClassMap,
      exportFileMap,
      exportSheet,
      getCss,
      importClassMap,
      importFileMap,
      importSheet,
      registerTheme,
    } = compiler
    const promises: Promise<void>[] = []
    if (!initializedCompilers.has(compiler)) {
      if (watch) {
        context.addDependency(sheetFile)
        context.addDependency(classMapFile)
        context.addDependency(fileMapFile)
        context.addDependency(themeFile)
        // restart loader issue
        // loader should read files when they exist in watch mode
        if (existsSync(sheetFile))
          importSheet(JSON.parse(readFileSync(sheetFile, 'utf-8')))
        if (existsSync(classMapFile))
          importClassMap(JSON.parse(readFileSync(classMapFile, 'utf-8')))
        if (existsSync(fileMapFile))
          importFileMap(JSON.parse(readFileSync(fileMapFile, 'utf-8')))
        if (existsSync(themeFile)) {
          const config = JSON.parse(readFileSync(themeFile, 'utf-8')) ?? {}
          registerTheme(withTailwindCss(config.theme ?? {}, config))
          for (const file of tailwindCssFiles(config))
            context.addDependency(file)
        }
      } else {
        importFileMap(defaultFileMap)
        importClassMap(defaultClassMap)
        importSheet(defaultSheet)
        registerTheme(theme)
      }
      initializedCompilers.add(compiler)
    }
    const id = sourceFilePath(context.resourcePath)
    let relCssDir = relative(dirname(id), cssDir).replaceAll('\\', '/')

    // POSIX-normalize (see the coordinator-mode note in the loader) so bucket
    // keys match the canonical map / FILE_ROUTES on Windows.
    const relativePath = relative(process.cwd(), id).replaceAll('\\', '/')

    if (!relCssDir.startsWith('./')) relCssDir = `./${relCssDir}`
    const snapshot = takeExtractOutput(
      codeExtract(
        relativePath,
        source.toString(),
        libPackage,
        relCssDir,
        singleCss,
        false,
        true,
        importAliases,
      ),
      false,
    )
    const { code, map, cssFile, updatedBaseStyle, dependencies = [] } = snapshot
    for (const dependency of dependencies) {
      context.addDependency(resolve(dependency))
    }
    const sourceMap = parseSourceMap(map)
    if (updatedBaseStyle && watch) {
      // update base style
      promises.push(
        stateWriter.write(
          join(cssDir, 'devup-ui.css'),
          getCss(null, false),
          'utf-8',
        ),
      )
    }
    if (cssFile && watch) {
      // don't write file when build
      promises.push(
        stateWriter.write(
          join(cssDir, basename(cssFile)),
          `/* ${context.resourcePath} ${Date.now()} */`,
        ),
        stateWriter.write(sheetFile, exportSheet()),
        stateWriter.write(classMapFile, exportClassMap()),
        stateWriter.write(fileMapFile, exportFileMap()),
      )
    }
    Promise.all(promises).then(
      () => callback(null, code, sourceMap),
      (error) => callback(toLoaderError(error)),
    )
  } catch (error) {
    callback(toLoaderError(error))
  }
}

/** @internal Reset init state for testing purposes only */
export function resetStandaloneLoader(): void {
  initializedCompilers = new WeakSet<DevupCompiler>()
}
