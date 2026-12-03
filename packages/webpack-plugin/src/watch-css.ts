import {
  type DevupCompiler,
  getFileNumByFilename,
} from '@devup-ui/plugin-utils'

import { servedCss } from './served-css'

interface RebuildingCompilation<Module extends object> {
  rebuildModule(module: Module, callback: (error?: Error | null) => void): void
}

interface WatchCssCompilation<
  Module extends object,
> extends RebuildingCompilation<Module> {
  readonly hooks: {
    readonly finishModules: {
      tapPromise(
        options: { readonly name: string; readonly stage: number },
        callback: (modules: Iterable<Module>) => Promise<void>,
      ): void
    }
  }
}

interface FinishMakeCompilation<
  Module extends object,
> extends RebuildingCompilation<Module> {
  readonly modules: Iterable<Module>
}

interface FinishMakeHooks<Compilation> {
  readonly finishMake: {
    tapPromise(
      name: string,
      callback: (compilation: Compilation) => Promise<void>,
    ): void
  }
}

const NAME = 'DevupUIWebpackPluginWatchCss'

/**
 * Rebuild every devup-ui CSS module of `compilation` that was built with an
 * older stylesheet than the engine now holds
 */
async function rebuildStaleCss<Module extends object>(
  compilation: RebuildingCompilation<Module>,
  compiler: Pick<DevupCompiler, 'getCss'>,
  modules: Iterable<Module>,
): Promise<void> {
  const served = servedCss(compilation)
  await Promise.all(
    [...modules].map(async (module) => {
      if (!('resource' in module) || typeof module.resource !== 'string') return
      const css = served.get(module.resource)
      if (
        css === undefined ||
        css === compiler.getCss(getFileNumByFilename(module.resource), true)
      )
        return
      await new Promise<void>((resolve, reject) => {
        compilation.rebuildModule(module, (error) => {
          if (error) reject(error)
          else resolve()
        })
      })
    }),
  )
}

/** Webpack: rebuild stale CSS modules once every module is built */
export function reconcileWatchCss<Module extends object>(
  compilation: WatchCssCompilation<Module>,
  compiler: Pick<DevupCompiler, 'getCss'>,
): void {
  compilation.hooks.finishModules.tapPromise(
    { name: NAME, stage: Number.MAX_SAFE_INTEGER },
    (modules) => rebuildStaleCss(compilation, compiler, modules),
  )
}

/**
 * Rspack: the same once the make phase ends, the only point where Rspack lets
 * a module be rebuilt (it rejects `rebuildModule` from `finishModules`)
 */
export function reconcileWatchCssAtFinishMake<
  Module extends object,
  Compilation extends FinishMakeCompilation<Module>,
>(
  hooks: FinishMakeHooks<Compilation>,
  compiler: Pick<DevupCompiler, 'getCss'>,
): void {
  hooks.finishMake.tapPromise(NAME, (compilation) =>
    rebuildStaleCss(compilation, compiler, compilation.modules),
  )
}
