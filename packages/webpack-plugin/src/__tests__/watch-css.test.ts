import assert from 'node:assert/strict'

import { loadCompiler } from '@devup-ui/plugin-utils'
import { afterEach, expect, it, mock, spyOn } from 'bun:test'

import { servedCss } from '../served-css'
import { reconcileWatchCss, reconcileWatchCssAtFinishMake } from '../watch-css'

const wasm = loadCompiler('wasm')

type CssModule = { readonly resource?: unknown }
type Finish = (modules: Iterable<CssModule>) => Promise<void>

afterEach(() => mock.restore())

function compilation(error: Error | null = null) {
  let finish: Finish | undefined
  const rebuilt: CssModule[] = []
  const owner = {
    hooks: {
      finishModules: {
        tapPromise(
          _options: { readonly name: string; readonly stage: number },
          callback: Finish,
        ) {
          finish = callback
        },
      },
    },
    rebuildModule(module: CssModule, callback: (error?: Error | null) => void) {
      rebuilt.push(module)
      callback(error)
    },
  }
  reconcileWatchCss(owner, loadCompiler('wasm'))
  assert(finish)
  return { owner, finish, rebuilt }
}

it('leaves unrelated and already-current modules unchanged', async () => {
  // Given: CSS that is current and modules outside the CSS loader record.
  spyOn(wasm, 'getCss').mockReturnValue('current')
  const { owner, finish, rebuilt } = compilation()
  servedCss(owner).set('/devup-ui.css', 'current')
  // When: native module completion reaches reconciliation.
  await finish([
    {},
    { resource: 1 },
    { resource: '/other.css' },
    { resource: '/devup-ui.css' },
  ])
  // Then: no module needs rebuilding.
  expect(rebuilt).toEqual([])
})

it('rebuilds a stale CSS module before module completion resolves', async () => {
  // Given: a module built before the final extraction updated the sheet.
  spyOn(wasm, 'getCss').mockReturnValue('current')
  const { owner, finish, rebuilt } = compilation()
  const module = { resource: '/devup-ui.css' }
  servedCss(owner).set(module.resource, 'stale')
  // When: the final generation is reconciled.
  await finish([module])
  // Then: native rebuilding completes for the stale module in this compilation.
  expect(rebuilt).toEqual([module])
})

it('rejects module completion when native CSS rebuilding fails', async () => {
  // Given: a stale module whose genuine loader rebuild fails.
  spyOn(wasm, 'getCss').mockReturnValue('current')
  const error = new Error('CSS loader failed')
  const { owner, finish } = compilation(error)
  servedCss(owner).set('/devup-ui.css', 'stale')
  // When: reconciliation awaits the failed rebuild.
  const completion = finish([{ resource: '/devup-ui.css' }])
  // Then: the original failure propagates instead of publishing stale success.
  await expect(completion).rejects.toBe(error)
})

it('reads the retained namespace method when a delayed completion runs', async () => {
  // Given
  const selected = loadCompiler('wasm')
  const { owner, finish, rebuilt } = compilation()
  const method = spyOn(selected, 'getCss')
  servedCss(owner).set('/devup-ui.css', 'stale')
  // When
  await finish([{ resource: '/devup-ui.css' }])
  // Then
  expect(method).toHaveBeenCalledTimes(1)
  expect(rebuilt).toEqual([{ resource: '/devup-ui.css' }])
})

it('rebuilds stale CSS modules of a compilation when Rspack ends its make phase', async () => {
  // Given: Rspack, which rebuilds modules only once the make phase ends.
  spyOn(wasm, 'getCss').mockReturnValue('current')
  let finishMake: ((compilation: object) => Promise<void>) | undefined
  reconcileWatchCssAtFinishMake(
    {
      finishMake: {
        tapPromise(name, callback) {
          expect(name).toBe('DevupUIWebpackPluginWatchCss')
          finishMake = callback
        },
      },
    },
    loadCompiler('wasm'),
  )
  assert(finishMake)
  const rebuilt: CssModule[] = []
  const stale = { resource: '/devup-ui-0.css' }
  const current = { resource: '/devup-ui.css' }
  const owner = {
    modules: [stale, current, {}],
    rebuildModule(module: CssModule, callback: (error?: Error | null) => void) {
      rebuilt.push(module)
      callback()
    },
  }
  servedCss(owner).set(stale.resource, 'stale')
  servedCss(owner).set(current.resource, 'current')
  // When: the make phase ends.
  await finishMake(owner)
  // Then: only the stale module is rebuilt, within that compilation.
  expect(rebuilt).toEqual([stale])
})
