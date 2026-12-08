import { join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { expect, it, mock, spyOn } from 'bun:test'

import { lifecycle, watcher } from './plugin-lifecycle-fixture'

const wasm = utils.loadCompiler('wasm')

const COMPONENT = (name: string, color: string) =>
  `import {Box} from "@devup-ui/react"; export const ${name}=()=> <Box color="${color}"/>`

/** A dev server of a project whose page imports A, extracted once */
async function devServer(environments: boolean) {
  const state = await lifecycle({ singleCss: false })
  state.project.write('src/A.tsx', COMPONENT('A', 'red'))
  state.project.write(
    'src/page.tsx',
    'import {A} from "./A"; export const Page=()=> <A/>',
  )
  const watching = watcher()
  const invalidateAll = mock()
  const send = mock()
  const server = {
    config: state.config,
    watcher: watching,
    ...(environments
      ? {
          environments: {
            client: {
              name: 'client',
              config: state.config,
              moduleGraph: { invalidateAll },
            },
          },
        }
      : { moduleGraph: { invalidateAll } }),
    ws: { send },
  }
  state.plugin.configureServer(server)
  const context = { environment: { name: 'client' }, addWatchFile() {} }
  await state.plugin.buildStart.call(context)
  const id = join(state.project.root, 'src/A.tsx').replaceAll('\\', '/')
  await state.plugin.transform.call(context, COMPONENT('A', 'red'), id)
  /** Add a file the page imports, as the watcher reports it */
  const addImported = async () => {
    state.project.write('src/C.tsx', COMPONENT('C', 'blue'))
    state.project.write(
      'src/page.tsx',
      'import {A} from "./A"; import {C} from "./C"; export const Page=()=> <><A/><C/></>',
    )
    watching.emit('all', 'add', join(state.project.root, 'src/C.tsx'))
    watching.emit('all', 'change', join(state.project.root, 'src/page.tsx'))
    await state.plugin.buildStart.call(context)
  }
  return { state, server, watching, invalidateAll, send, addImported, id }
}

for (const environments of [true, false])
  it(`starts the engine again as a fresh start once the files change what it plans (environments=${environments})`, async () => {
    // Given
    const dev = await devServer(environments)
    using state = dev.state
    using reset = spyOn(wasm, 'resetBuildState')
    using theme = spyOn(wasm, 'registerTheme')
    using seed = spyOn(wasm, 'seedFileMap')
    // When
    await dev.addImported()
    // Then: the engine starts again, set up as at the start
    expect(reset).toHaveBeenCalledTimes(1)
    expect(theme).toHaveBeenCalledWith({})
    expect(seed).toHaveBeenCalled()
    expect(reset.mock.invocationCallOrder[0]!).toBeLessThan(
      seed.mock.invocationCallOrder[0]!,
    )
    // Every module extracts again, after a full reload
    expect(dev.invalidateAll).toHaveBeenCalledTimes(1)
    expect(dev.send).toHaveBeenCalledWith({ type: 'full-reload' })
    // The module extracts again rather than from the session before
    using extract = spyOn(wasm, 'codeExtract')
    await state.plugin.transform.call(
      { environment: { name: 'client' }, addWatchFile() {} },
      COMPONENT('A', 'red'),
      dev.id,
    )
    expect(extract).toHaveBeenCalledTimes(1)
    // A content edit keeps the session
    state.project.write('src/C.tsx', COMPONENT('C', 'green'))
    dev.watching.emit('all', 'change', join(state.project.root, 'src/C.tsx'))
    await state.plugin.buildStart.call({ addWatchFile() {} })
    expect(reset).toHaveBeenCalledTimes(1)
  })

it('leaves an engine another build shares, and one no dev server serves, as it is', async () => {
  // Given
  const dev = await devServer(true)
  using state = dev.state
  using reset = spyOn(wasm, 'resetBuildState')
  const endOther = utils.beginBuild({})
  try {
    // When
    await dev.addImported()
  } finally {
    endOther()
  }
  // Then
  expect(reset).not.toHaveBeenCalled()
  expect(dev.send).not.toHaveBeenCalled()
  // A dev server closed (or replaced) serves no module to extract again
  const other = watcher()
  state.plugin.configureServer({ config: state.config, watcher: other })
  state.plugin.configureServer({ config: state.config, watcher: watcher() })
  state.project.write('src/D.tsx', COMPONENT('D', 'teal'))
  state.project.write(
    'src/page.tsx',
    'import {A} from "./A"; import {D} from "./D"; export const Page=()=> <><A/><D/></>',
  )
  state.plugin.closeBundle()
  await state.plugin.buildStart.call({ addWatchFile() {} })
  expect(reset).not.toHaveBeenCalled()
})
