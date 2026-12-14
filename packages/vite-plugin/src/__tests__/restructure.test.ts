import assert from 'node:assert/strict'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
              moduleGraph: { invalidateAll, getModulesByFile: () => undefined },
            },
          },
        }
      : { moduleGraph: { invalidateAll, getModulesByFile: () => undefined } }),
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
  state.plugin.configureServer({
    config: state.config,
    moduleGraph: { getModulesByFile: () => undefined },
    watcher: other,
  })
  state.plugin.configureServer({
    config: state.config,
    moduleGraph: { getModulesByFile: () => undefined },
    watcher: watcher(),
  })
  state.project.write('src/D.tsx', COMPONENT('D', 'teal'))
  state.project.write(
    'src/page.tsx',
    'import {A} from "./A"; import {D} from "./D"; export const Page=()=> <><A/><D/></>',
  )
  state.plugin.closeBundle()
  await state.plugin.buildStart.call({ addWatchFile() {} })
  expect(reset).not.toHaveBeenCalled()
})

const STYLED = (name: string, color: string) =>
  `import {Box} from "@devup-ui/react"; export const ${name}=()=> <Box bg="${color}"/>`

/**
 * A dev server of a page whose entry renders A and B, both extracted in the
 * client environment, and whose `load` hook serves sheets
 */
async function pageServer(
  environments: Record<string, { consumer: 'client' | 'server' }> = {
    client: { consumer: 'client' },
  },
) {
  const state = await lifecycle({ singleCss: false })
  const { project, plugin } = state
  project.write(
    'index.html',
    '<script type="module" src="/src/main.tsx"></script>',
  )
  project.write(
    'src/main.tsx',
    'import {A} from "./A"; import {B} from "./B"; export const app=[A,B]',
  )
  project.write('src/A.tsx', STYLED('A', 'red'))
  project.write('src/B.tsx', STYLED('B', 'blue'))
  // Numbered as a start of these files numbers them
  await plugin.configResolved(state.config)
  const watching = watcher()
  const invalidateAll = mock()
  const send = mock()
  plugin.configureServer({
    config: state.config,
    watcher: watching,
    environments: Object.fromEntries(
      Object.entries(environments).map(([name, { consumer }]) => [
        name,
        {
          name,
          config: { ...state.config, consumer },
          moduleGraph: { invalidateAll, getModulesByFile: () => undefined },
        },
      ]),
    ),
    ws: { send },
  })
  const load: unknown = Reflect.get(plugin, 'load')
  assert(typeof load === 'function')
  const context = (name = 'client') => ({
    environment: { name },
    addWatchFile() {},
  })
  const id = (path: string) => join(project.root, path).replaceAll('\\', '/')
  const transform = (path: string, name?: string) =>
    plugin.transform.call(
      context(name),
      readFileSync(join(project.root, path), 'utf8'),
      id(path),
    )
  await plugin.buildStart.call(context())
  for (const path of ['src/main.tsx', 'src/A.tsx', 'src/B.tsx'])
    await transform(path)
  return {
    state,
    send,
    invalidateAll,
    transform,
    load: (fileName: string): unknown =>
      Reflect.apply(load, plugin, [join(project.root, 'df/css', fileName)]),
    /** Write `path`, report it as the watcher does, and let it settle */
    async change(path: string, code: string, event = 'change') {
      project.write(path, code)
      watching.emit('all', event, join(project.root, path))
      await plugin.buildStart.call(context())
    },
  }
}

it('keeps the page when every module it holds extracts as before', async () => {
  // Given
  const dev = await pageServer()
  using state = dev.state
  using reset = spyOn(wasm, 'resetBuildState')
  using extract = spyOn(wasm, 'codeExtract')
  // When: A imports a module without styles
  state.project.write('src/label.ts', 'export const label = 1')
  await dev.change(
    'src/A.tsx',
    `import {label} from "./label"; ${STYLED('A', 'red')}; export const text=label`,
  )
  // Then: the engine started again and extracted B, which the page keeps
  expect(reset).toHaveBeenCalledTimes(1)
  expect(extract.mock.calls.map(([file]) => file)).toEqual(
    ['src/B.tsx', 'src/main.tsx'].map((path) =>
      join(state.project.root, path).replaceAll('\\', '/'),
    ),
  )
  expect(dev.send).not.toHaveBeenCalled()
  expect(dev.invalidateAll).not.toHaveBeenCalled()
  // The page loads A, which changed, and takes B from the restart
  await dev.transform('src/A.tsx')
  await dev.transform('src/B.tsx')
  expect(extract).toHaveBeenCalledTimes(3)
})

for (const [label, environments] of [
  [
    'a server environment served modules',
    { client: { consumer: 'client' }, ssr: { consumer: 'server' } },
  ],
  ['no client environment updates the page', { app: { consumer: 'client' } }],
] as const)
  it(`loads the page again when ${label}`, async () => {
    // Given
    const dev = await pageServer(environments)
    using state = dev.state
    await dev.transform('src/A.tsx', 'ssr')
    // When
    state.project.write('src/label.ts', 'export const label = 1')
    await dev.change(
      'src/A.tsx',
      `import {label} from "./label"; ${STYLED('A', 'red')}`,
    )
    // Then
    expect(dev.send).toHaveBeenCalledWith({ type: 'full-reload' })
    expect(dev.invalidateAll).toHaveBeenCalled()
  })

it('loads the page again when a module fails to extract again', async () => {
  // Given
  const dev = await pageServer()
  using state = dev.state
  using _extract = spyOn(wasm, 'codeExtract').mockImplementation(() => {
    throw new Error('broken')
  })
  // When
  state.project.write('src/label.ts', 'export const label = 1')
  await dev.change(
    'src/A.tsx',
    `import {label} from "./label"; ${STYLED('A', 'red')}`,
  )
  // Then
  expect(dev.send).toHaveBeenCalledWith({ type: 'full-reload' })
})

it('loads the page again when a sheet cannot be written', async () => {
  // Given: the stylesheet directory is a file
  const dev = await pageServer()
  using state = dev.state
  using error = spyOn(console, 'error').mockImplementation(() => {})
  const cssDir = join(state.project.root, 'df/css')
  rmSync(cssDir, { recursive: true, force: true })
  writeFileSync(cssDir, '')
  // When: a new module renders in A, with styles of its own
  state.project.write('src/C.tsx', STYLED('C', 'teal'))
  await dev.change(
    'src/A.tsx',
    `import {C} from "./C"; ${STYLED('A', 'red')}; export const c=C`,
  )
  // Then
  expect(error).toHaveBeenCalled()
  expect(dev.send).toHaveBeenCalledWith({ type: 'full-reload' })
})

it('serves the sheets of the settled engine, and writes the ones the page holds', async () => {
  // Given: the page holds every sheet, then B extracts again with other
  // styles without the page loading its sheet again
  const dev = await pageServer()
  using state = dev.state
  const cssDir = join(state.project.root, 'df/css')
  const sheet = (fileName: string) =>
    readFileSync(join(cssDir, fileName), 'utf8')
  const names = readdirSync(cssDir)
  const ofB = names.find((name) => sheet(name).includes('blue'))
  assert(ofB)
  for (const name of names) dev.load(name)
  await dev.change('src/B.tsx', STYLED('B', 'navy'))
  await dev.transform('src/B.tsx')
  // When: a sheet loads while the reservation has yet to settle
  state.project.write('src/label.ts', 'export const label = 1')
  const changing = dev.change(
    'src/A.tsx',
    `import {label} from "./label"; ${STYLED('A', 'red')}`,
  )
  const loading = dev.load(ofB)
  // Then: it waits for the engine to settle, and every sheet on disk is
  // what the settled engine serves
  expect(loading).toBeInstanceOf(Promise)
  await changing
  expect(await loading).toContain('navy')
  for (const name of names) expect(sheet(name)).toBe(String(dev.load(name)))
})
