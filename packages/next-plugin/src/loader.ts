import { relative, resolve } from 'node:path'

import type { RawLoaderDefinitionFunction } from 'webpack'

import {
  callCoordinator,
  prewarmedOutput,
  resetCoordinatorClient,
} from './coordinator-client'
import { parseSourceMap, sourceFilePath, toLoaderError } from './loader-shared'
import type { DevupUIStandaloneLoaderOptions } from './standalone-loader'

export { sourceFilePath } from './loader-shared'
export type { DevupUIStandaloneLoaderOptions } from './standalone-loader'

/** Options of the Turbopack loader that shares the coordinator's sheet. */
export interface DevupUICoordinatorLoaderOptions {
  coordinatorPortFile: string
  /** Share already extracted production modules within a loader worker. */
  preload?: boolean
  /** Every file the theme is read from, relative to the project root or absolute */
  themeFiles?: string[]
  /** Changes with the settings and theme, so Turbopack re-runs the loader then */
  stateKey?: string
}

export type DevupUILoaderOptions =
  DevupUICoordinatorLoaderOptions | DevupUIStandaloneLoaderOptions

function isCoordinatorOptions(
  options: DevupUILoaderOptions,
): options is DevupUICoordinatorLoaderOptions {
  return !!options.coordinatorPortFile
}

type StandaloneLoader = typeof import('./standalone-loader')

/**
 * The standalone path, loaded on its first use. Every Turbopack loader worker
 * requires this module and, in coordinator mode, only sends the source over
 * HTTP: loading the engine glue and `plugin-utils` there would be startup
 * work each worker pays for nothing.
 */
let standalone: StandaloneLoader | undefined

interface CoordinatorResponse {
  code?: string
  error?: string
  map?: string
  dependencies: string[]
}

function parseCoordinatorResponse(content: string): CoordinatorResponse {
  const data: unknown = JSON.parse(content)
  if (typeof data !== 'object' || data === null) {
    return { dependencies: [] }
  }

  const record = data as Record<string, unknown>
  return {
    code: typeof record.code === 'string' ? record.code : undefined,
    error: typeof record.error === 'string' ? record.error : undefined,
    map: typeof record.map === 'string' ? record.map : undefined,
    dependencies: Array.isArray(record.dependencies)
      ? record.dependencies.filter(
          (dependency): dependency is string => typeof dependency === 'string',
        )
      : [],
  }
}

function coordinatorExtract(
  portFile: string,
  body: string,
  callback: (
    err: Error | null,
    content?: string,
    sourceMap?: string | null,
    dependencies?: string[],
  ) => void,
): void {
  callCoordinator(
    portFile,
    { path: '/extract', method: 'POST', body },
    (error, reply) => {
      if (reply === undefined) {
        callback(error)
        return
      }
      try {
        const data = parseCoordinatorResponse(reply.body)
        if (reply.statusCode !== 200) {
          callback(new Error(data.error ?? 'Coordinator error'))
          return
        }
        if (data.code === undefined) {
          callback(new Error('Coordinator response missing code'))
          return
        }
        const sourceMap = parseSourceMap(data.map)
        callback(null, data.code, sourceMap, data.dependencies)
      } catch (e) {
        callback(toLoaderError(e))
      }
    },
  )
}

const devupUILoader: RawLoaderDefinitionFunction<DevupUILoaderOptions> =
  function (source) {
    const options = this.getOptions()

    // Coordinator mode: use this session's prewarmed result or ask the server.
    if (isCoordinatorOptions(options)) {
      const { coordinatorPortFile, themeFiles = [] } = options
      this.addDependency(coordinatorPortFile)
      // Extraction reads theme tokens: re-run when the theme changes (the
      // coordinator registers the new theme before it answers).
      for (const file of themeFiles) this.addDependency(resolve(file))
      const callback = this.async()
      // POSIX-normalize so the engine's bucket key matches the canonical map
      // and FILE_ROUTES keys (both built with forward slashes). Without this,
      // canonical collapse and atom hoisting silently no-op on Windows.
      const resourcePath = sourceFilePath(this.resourcePath)
      const relativePath = relative(process.cwd(), resourcePath).replaceAll(
        '\\',
        '/',
      )
      const code = source.toString()
      const finish = (
        content: string | undefined,
        map: string | null | undefined,
        dependencies: string[] = [],
      ) => {
        for (const dependency of dependencies)
          this.addDependency(resolve(dependency))
        callback(null, content, map as Parameters<typeof callback>[2])
      }
      const extract = () =>
        coordinatorExtract(
          coordinatorPortFile,
          JSON.stringify({ filename: relativePath, code, resourcePath }),
          (err, content, sourceMap, dependencies) => {
            if (err) return callback(err)
            finish(content, sourceMap, dependencies)
          },
        )
      if (options.preload) {
        void prewarmedOutput(coordinatorPortFile, relativePath, code).then(
          (hit) => {
            if (hit) finish(hit.code, null, hit.dependencies)
            else extract()
          },
          callback,
        )
      } else extract()
      return
    }

    // Non-coordinator mode retains one selected compiler through callbacks.
    const callback = this.async()
    import('./standalone-loader').then((loaded) => {
      standalone = loaded
      loaded.runStandaloneLoader(this, source, options, callback)
    }, callback)
  }
export default devupUILoader

/** @internal Reset init state for testing purposes only */
export const resetInit = () => {
  standalone?.resetStandaloneLoader()
  resetCoordinatorClient()
}
