import {
  type DevupCompiler,
  getFileNumByFilename,
} from '@devup-ui/plugin-utils'

import { servedCss } from './served-css'

type Engine = Pick<DevupCompiler, 'getCss'>

/** A webpack watch and the stylesheets its last compilation served */
interface ServingWatch {
  readonly engine: Engine
  readonly invalidate: () => void
  /** Compiling, or told to compile again: its compilation serves anew */
  busy: boolean
  served: ReadonlyMap<string, string>
}

interface Tap<Args extends unknown[]> {
  tap(name: string, callback: (...args: Args) => void): void
}

export interface ServingHooks {
  readonly watchRun: Tap<[unknown]>
  readonly afterDone: Tap<[{ readonly compilation: object }]>
  readonly failed: Tap<[unknown]>
  readonly watchClose: Tap<[]>
}

declare global {
  var __devupUiServingWatches: Set<ServingWatch> | undefined
}

/**
 * Every watch of the process: Next runs a webpack compiler for the server and
 * one for the browser over one engine, each through a plugin of its own
 */
function servingWatches(): Set<ServingWatch> {
  return (globalThis.__devupUiServingWatches ??= new Set())
}

/** Whether `engine` now holds another stylesheet than one `served` */
export function servesStale(
  engine: Engine,
  served: ReadonlyMap<string, string>,
): boolean {
  for (const [path, css] of served)
    if (engine.getCss(getFileNumByFilename(path), true) !== css) return true
  return false
}

const NAME = 'DevupUIWebpackPluginStaleCss'

/** Compile again every idle watch over `engine` that served a stale stylesheet */
function compileStale(engine: Engine): void {
  for (const watch of servingWatches())
    if (
      watch.engine === engine &&
      !watch.busy &&
      servesStale(engine, watch.served)
    ) {
      watch.busy = true
      watch.invalidate()
    }
}

/**
 * Compile a webpack watch again once another compiler of the process changes
 * a stylesheet it served: a compilation builds its stylesheet modules from
 * the engine, but its watcher learns nothing of what another compiler
 * extracts. Each watch checks every idle one, itself included, once it ends
 * and watches again: one still compiling checks itself when it ends.
 */
export function compileOnStaleCss(
  hooks: ServingHooks,
  engine: Engine,
  invalidate: () => void,
): void {
  const watch: ServingWatch = {
    engine,
    invalidate,
    busy: false,
    served: new Map(),
  }
  const watches = servingWatches()
  watches.add(watch)
  hooks.watchRun.tap(NAME, () => {
    watch.busy = true
  })
  hooks.failed.tap(NAME, () => {
    watch.busy = false
  })
  hooks.watchClose.tap(NAME, () => {
    watches.delete(watch)
  })
  hooks.afterDone.tap(NAME, ({ compilation }) => {
    watch.busy = false
    watch.served = new Map(servedCss(compilation))
    // Once the watch watches the files again
    setImmediate(() => compileStale(engine))
  })
}
