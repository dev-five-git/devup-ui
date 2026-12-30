import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

import type { DevupCompiler, DevupEngine } from '@devup-ui/plugin-utils/types'
import type { RawLoaderDefinitionFunction } from 'webpack'

import { callCoordinator, resetCoordinatorClient } from './coordinator-client'

/** Options of a loader that fetches the CSS from the coordinator (Turbopack). */
export interface DevupUICoordinatorCssLoaderOptions {
  coordinatorPortFile: string
  /** Every file the theme is read from, relative to the project root or absolute */
  themeFiles?: string[]
  watch: boolean
  /** Changes with the settings and theme, so Turbopack re-runs the loader then */
  stateKey?: string
}

/** Options of a loader that reads the CSS in its own process. */
export interface DevupUIStandaloneCssLoaderOptions {
  engine?: DevupEngine
  watch: boolean
  coordinatorPortFile?: undefined
  sheetFile: string
  classMapFile: string
  fileMapFile: string
  themeFile: string
  /** Every file the theme is read from (devup.json, its extends, Tailwind CSS) */
  themeFiles?: string[]
  theme?: object
  defaultSheet: object
  defaultClassMap: object
  defaultFileMap: object
}

export type DevupUICssLoaderOptions =
  DevupUICoordinatorCssLoaderOptions | DevupUIStandaloneCssLoaderOptions

function isCoordinatorOptions(
  options: DevupUICssLoaderOptions,
): options is DevupUICoordinatorCssLoaderOptions {
  return !!options.coordinatorPortFile
}

// Turbopack normally resolves one placeholder, optionally with a bucket
// query. Preserve the filename form accepted by the standalone loader too.
function coordinatorFileNumber(path: string): number | null {
  const match =
    /[?&]fileNum=(\d+)/.exec(path) ??
    /(?:^|[\\/])devup-ui-(\d+)\.css$/.exec(path.split('?', 1)[0])
  return match ? Number.parseInt(match[1], 10) : null
}

// The CSS worker reads an already extracted sheet. Only standalone mode
// needs the compiler, and it never extracts JS or resolves JS imports.
let compilerForTesting: DevupCompiler | undefined
const compilers = new Map<DevupEngine, DevupCompiler>()
function cssCompiler(engine: DevupEngine = 'native'): DevupCompiler {
  if (compilerForTesting) return compilerForTesting
  const cached = compilers.get(engine)
  if (cached) return cached
  const utils: typeof import('@devup-ui/plugin-utils') = createRequire(
    import.meta.url,
  )('@devup-ui/plugin-utils')
  const compiler = utils.loadCompiler(engine)
  compilers.set(engine, compiler)
  return compiler
}

let initializedCompilers = new WeakSet<DevupCompiler>()
function fetchCssFromCoordinator(
  portFile: string,
  fileNum: number | null,
  version: string | undefined,
  importMainCss: boolean,
  waitForIdle: boolean,
  callback: (err: Error | null, css?: string) => void,
): void {
  const params = new URLSearchParams()
  if (fileNum != null) params.set('fileNum', String(fileNum))
  if (version !== undefined) params.set('v', version)
  params.set('importMainCss', String(importMainCss))
  if (waitForIdle) params.set('waitForIdle', 'true')
  callCoordinator(
    portFile,
    { path: `/css?${params.toString()}`, method: 'GET' },
    (error, reply) => {
      if (reply === undefined) {
        callback(error)
        return
      }
      if (reply.statusCode !== 200) {
        // The coordinator says why (e.g. which files never extracted).
        callback(
          new Error(
            reply.body
              ? `Coordinator CSS error: ${reply.statusCode}: ${reply.body}`
              : `Coordinator CSS error: ${reply.statusCode}`,
          ),
        )
        return
      }
      callback(null, reply.body)
    },
  )
}

const devupUICssLoader: RawLoaderDefinitionFunction<DevupUICssLoaderOptions> =
  function (source, map, meta) {
    const options = this.getOptions()

    // Coordinator mode: fetch live CSS from coordinator (disk content is stale)
    if (isCoordinatorOptions(options)) {
      const { coordinatorPortFile, themeFiles = [], watch } = options
      // The CSS is the sheet of one coordinator session, which writes a port
      // file of its own: like the source loader, never reuse it in another.
      this.addDependency(coordinatorPortFile)
      // The sheet holds the theme's variables: re-run when the theme changes.
      for (const file of themeFiles) this.addDependency(resolve(file))
      const callback = this.async()
      // Check both resourcePath and resourceQuery for ?fileNum=N
      // Turbopack may embed query in resourcePath or provide it via resourceQuery
      const resourceQuery =
        (this as unknown as { resourceQuery?: string }).resourceQuery ?? ''
      const pathWithQuery = this.resourcePath + resourceQuery
      const fileNum = coordinatorFileNumber(pathWithQuery)
      const importMainCss = fileNum !== null
      // The content a `next dev` per-file stylesheet was named after
      const version = /[?&]v=([0-9a-f]+)/.exec(pathWithQuery)?.[1]
      fetchCssFromCoordinator(
        coordinatorPortFile,
        fileNum,
        version,
        importMainCss,
        !watch,
        callback,
      )
      return
    }

    const {
      watch,
      engine,
      sheetFile,
      classMapFile,
      fileMapFile,
      themeFile,
      theme,
      defaultClassMap,
      defaultFileMap,
      defaultSheet,
    } = options

    let content: string | typeof source
    try {
      const compiler = cssCompiler(engine)
      const {
        getCss,
        importClassMap,
        importFileMap,
        importSheet,
        registerTheme,
      } = compiler
      if (!initializedCompilers.has(compiler)) {
        if (watch) {
          // restart loader issue
          // loader should read files when they exist in watch mode
          if (existsSync(sheetFile))
            importSheet(JSON.parse(readFileSync(sheetFile, 'utf-8')))
          if (existsSync(classMapFile))
            importClassMap(JSON.parse(readFileSync(classMapFile, 'utf-8')))
          if (existsSync(fileMapFile))
            importFileMap(JSON.parse(readFileSync(fileMapFile, 'utf-8')))
          if (existsSync(themeFile))
            registerTheme(
              JSON.parse(readFileSync(themeFile, 'utf-8'))?.['theme'] ?? {},
            )
        } else {
          importFileMap(defaultFileMap)
          importClassMap(defaultClassMap)
          importSheet(defaultSheet)
          registerTheme(theme)
        }
        initializedCompilers.add(compiler)
      }

      content = !watch
        ? source
        : getCss(coordinatorFileNumber(this.resourcePath), true)
    } catch (error) {
      this.callback(error instanceof Error ? error : new Error(String(error)))
      return
    }
    this.callback(null, content, map, meta)
  }
export default devupUICssLoader

/** @internal Reset init state for testing purposes only */
export const resetInit = () => {
  initializedCompilers = new WeakSet<DevupCompiler>()
  compilers.clear()
  resetCoordinatorClient()
}

export function setWasmForTesting(value: DevupCompiler | undefined): void {
  compilerForTesting = value
}
