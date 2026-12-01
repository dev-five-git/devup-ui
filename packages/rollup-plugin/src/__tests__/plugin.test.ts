import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import * as pluginUtils from '@devup-ui/plugin-utils'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'

import { DevupUI as PublicDevupUI } from '../index'
import {
  defineDefaultTheme,
  DevupUI,
  type DevupUIRollupPluginOptions,
  joinSheets,
} from '../plugin'
import type {
  BuildContext,
  BundleContext,
  DevupUIRollupPlugin,
  OutputFileLike,
} from '../types'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rollup-plugin-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(files: Record<string, string>) {
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
  }
}

function context(watchMode = false) {
  const emitted: { name: string; source: string }[] = []
  const imports = new Map<string, readonly string[]>()
  const ctx = {
    meta: { watchMode },
    warn: mock((_message: string) => {}),
    addWatchFile: mock((_id: string) => {}),
    emitFile: mock((file: { name: string; source: string }) => {
      emitted.push({ name: file.name, source: file.source })
      return file.name
    }),
    getModuleInfo: (id: string) => {
      const importedIds = imports.get(id)
      return importedIds ? { importedIds } : null
    },
  } satisfies BuildContext & BundleContext
  return { ctx, emitted, imports }
}

function plugins(options: Partial<DevupUIRollupPluginOptions> = {}) {
  const [main, mdx] = DevupUI({ root, ...options })
  return { main, mdx }
}

type Hooks = Required<DevupUIRollupPlugin>

async function transform(
  plugin: DevupUIRollupPlugin,
  ctx: BuildContext,
  code: string,
  id: string,
) {
  return (plugin.transform as Hooks['transform']).handler.call(ctx, code, id)
}

const BOX = `import { Box } from '@devup-ui/react'
export const App = () => <Box bg="red" p={2} />
`

describe('helpers', () => {
  it('defines the default theme without moving a column', () => {
    const code = 'const t = process.env.DEVUP_UI_DEFAULT_THEME ?? "default"'
    const defined = defineDefaultTheme(code, 'dark')
    expect(defined).toBe(`const t = ("dark"${' '.repeat(26)}) ?? "default"`)
    expect(defined.length).toBe(code.length)
  })

  it('defines an undefined theme and a theme longer than the expression', () => {
    expect(
      defineDefaultTheme('process.env.DEVUP_UI_DEFAULT_THEME', undefined),
    ).toBe(`(undefined${' '.repeat(23)})`)
    const long = 'a'.repeat(40)
    expect(
      defineDefaultTheme('x(process.env.DEVUP_UI_DEFAULT_THEME)', long),
    ).toBe(`x(("${long}"))`)
    expect(
      defineDefaultTheme('process.env.DEVUP_UI_DEFAULT_THEMES', 'dark'),
    ).toBe('process.env.DEVUP_UI_DEFAULT_THEMES')
  })

  it('joins stylesheets under one license banner', () => {
    const banner =
      '/*! devup-ui v1 | Apache License 2.0 | https://devup-ui.com */'
    expect(joinSheets([`${banner}.a{}`, `${banner}.b{}`])).toBe(
      `${banner}.a{}.b{}`,
    )
    expect(joinSheets(['.a{}', '.b{}'])).toBe('.a{}.b{}')
    expect(joinSheets([])).toBe('')
  })

  it('exports the plugin factory', () => {
    expect(PublicDevupUI).toBe(DevupUI)
    const [main, mdx] = PublicDevupUI()
    expect(main.name).toBe('devup-ui')
    expect(mdx.name).toBe('devup-ui:mdx')
  })
})

describe('buildStart', () => {
  it('writes the generated types and watches the theme inputs', async () => {
    write({
      'devup.json': JSON.stringify({
        theme: { colors: { default: { primary: '#123456' } } },
      }),
      'src/App.tsx': BOX,
    })
    const { main } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, { input: { app: 'src/App.tsx' } })
    expect(readFileSync(join(root, 'df/.gitignore'), 'utf-8')).toBe('*')
    expect(existsSync(join(root, 'df/compat.d.ts'))).toBe(true)
    expect(readFileSync(join(root, 'df/theme.d.ts'), 'utf-8')).toContain(
      'primary',
    )
    expect(ctx.addWatchFile).toHaveBeenCalledWith(resolve(root, 'devup.json'))
    main.closeBundle?.()
  })

  it('reads the project from Rolldown cwd when no root is given', async () => {
    write({ 'devup.json': '{}' })
    const [main] = DevupUI()
    const { ctx } = context()
    await main.buildStart?.call(ctx, { input: 'src/missing.tsx', cwd: root })
    expect(existsSync(join(root, 'df/theme.d.ts'))).toBe(true)
    main.closeBundle?.()
  })

  it('only generates the types in library mode', async () => {
    write({ 'src/App.tsx': BOX })
    const reserve = spyOn(pluginUtils, 'createSharedSlotReservation')
    try {
      const { main } = plugins({ extractCss: false })
      const { ctx } = context()
      await main.buildStart?.call(ctx, { input: ['src/App.tsx'] })
      expect(existsSync(join(root, 'df/theme.d.ts'))).toBe(true)
      const slots = reserve.mock.results[0].value as {
        reservedIds: readonly string[]
      }
      expect(slots.reservedIds).toEqual([])
      expect(await transform(main, ctx, BOX, join(root, 'src/App.tsx'))).toBe(
        null,
      )
      main.closeBundle?.()
    } finally {
      reserve.mockRestore()
    }
  })

  it('warns and goes on when file numbering fails', async () => {
    write({ 'src/App.tsx': BOX })
    const numbering = spyOn(
      pluginUtils,
      'collectNumberedFiles',
    ).mockImplementation(() => {
      throw new Error('scan failed')
    })
    try {
      const { main } = plugins()
      const { ctx } = context()
      await main.buildStart?.call(ctx, {})
      expect(ctx.warn.mock.calls[0][0]).toContain(
        'Rollup file numbering failed: scan failed',
      )
      main.closeBundle?.()
    } finally {
      numbering.mockRestore()
    }
  })

  it('fails a one-shot build on a broken devup.json', async () => {
    write({ 'devup.json': '{ broken' })
    const { main } = plugins()
    const { ctx } = context()
    let failure: unknown
    try {
      await main.buildStart?.call(ctx, {})
    } catch (error) {
      failure = error
    }
    expect(failure).toBeInstanceOf(Error)
    // The failed build ends, so the next one starts over
    main.buildEnd?.(failure as Error)
    write({ 'devup.json': '{}' })
    await main.buildStart?.call(ctx, {})
    expect(existsSync(join(root, 'df/theme.d.ts'))).toBe(true)
    main.closeBundle?.()
  })

  it('keeps watching on a broken devup.json', async () => {
    write({ 'devup.json': '{ broken' })
    const errors = spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { main } = plugins()
      const { ctx } = context(true)
      await main.buildStart?.call(ctx, {})
      expect(errors).toHaveBeenCalledTimes(1)
      main.closeWatcher?.()
    } finally {
      errors.mockRestore()
    }
  })

  it('keeps the engine across watch rebuilds', async () => {
    write({ 'src/App.tsx': BOX })
    const begin = spyOn(pluginUtils, 'beginBuild')
    try {
      const { main } = plugins()
      const { ctx } = context(true)
      await main.buildStart?.call(ctx, {})
      main.closeBundle?.()
      main.buildEnd?.()
      await main.buildStart?.call(ctx, {})
      expect(begin).toHaveBeenCalledTimes(1)
      main.closeWatcher?.()
      await main.buildStart?.call(ctx, {})
      expect(begin).toHaveBeenCalledTimes(2)
      main.closeWatcher?.()
    } finally {
      begin.mockRestore()
    }
  })
})

describe('stylesheet modules', () => {
  it('resolves the stylesheets of the css directory to virtual modules', () => {
    const { main } = plugins()
    const resolveId = (main.resolveId as Hooks['resolveId']).handler
    const importer = join(root, 'src/App.tsx')
    expect(resolveId('../df/devup-ui/devup-ui-3.css', importer)).toBe(
      '\0devup-ui-sheet:devup-ui-3',
    )
    expect(resolveId('../df/devup-ui/devup-ui.css?inline', importer)).toBe(
      '\0devup-ui-sheet:devup-ui',
    )
    expect(resolveId(join(root, 'df/devup-ui/devup-ui.css'), undefined)).toBe(
      '\0devup-ui-sheet:devup-ui',
    )
    expect(resolveId('./devup-ui.css', importer)).toBe(null)
    expect(resolveId('./App.css', importer)).toBe(null)
  })

  it('resolves the stylesheets of a configured css directory', () => {
    const { main } = plugins({ cssDir: 'styles' })
    const resolveId = (main.resolveId as Hooks['resolveId']).handler
    expect(resolveId('../styles/devup-ui.css', join(root, 'src/App.tsx'))).toBe(
      '\0devup-ui-sheet:devup-ui',
    )
  })

  it('loads a stylesheet as an empty module', () => {
    const { main } = plugins()
    expect(main.load?.('\0devup-ui-sheet:devup-ui-3')).toEqual({
      code: '',
      moduleSideEffects: false,
    })
    expect(main.load?.(join(root, 'src/App.tsx'))).toBe(null)
  })
})

describe('transform', () => {
  it('extracts a source module and records the theme it compiled with', async () => {
    write({ 'src/App.tsx': BOX })
    const { main } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, {})
    const result = await transform(main, ctx, BOX, join(root, 'src/App.tsx'))
    expect(result?.code).toContain('className=')
    expect(result?.code).toContain('../df/devup-ui/devup-ui.css')
    expect(typeof result?.map).toBe('string')
    expect(result?.meta).toEqual({ 'devup-ui': { generation: 1 } })
    main.closeBundle?.()
  })

  it('watches the modules an extraction read', async () => {
    write({
      'src/tokens.ts': 'export const size = 3',
      'src/App.tsx': `import { Box } from '@devup-ui/react'
import { size } from './tokens'
export const App = () => <Box p={size} />
`,
    })
    const { main } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, { input: 'src/App.tsx' })
    ctx.addWatchFile.mockClear()
    await transform(
      main,
      ctx,
      readFileSync(join(root, 'src/App.tsx'), 'utf-8'),
      join(root, 'src/App.tsx'),
    )
    expect(
      ctx.addWatchFile.mock.calls.map(([file]) => resolve(file)),
    ).toContain(resolve(root, 'src/tokens.ts'))
    main.closeBundle?.()
  })

  it('leaves modules without Devup UI, virtual modules and other files alone', async () => {
    const { main } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, {})
    const file = join(root, 'src/plain.ts')
    expect(await transform(main, ctx, 'export const a = 1', file)).toBe(null)
    expect(await transform(main, ctx, BOX, '\0virtual.tsx')).toBe(null)
    expect(await transform(main, ctx, 'a{}', join(root, 'a.css'))).toBe(null)
    expect(await transform(main, ctx, '# MDX', join(root, 'a.mdx'))).toBe(null)
    main.closeBundle?.()
  })

  it('only defines the default theme in packages it does not compile', async () => {
    write({
      'devup.json': JSON.stringify({
        theme: { colors: { default: { a: '#000' }, dark: { a: '#fff' } } },
      }),
    })
    const { main } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, {})
    const file = join(root, 'node_modules/lib/index.js')
    expect(
      await transform(
        main,
        ctx,
        'export default process.env.DEVUP_UI_DEFAULT_THEME',
        file,
      ),
    ).toEqual({
      code: `export default ("default"${' '.repeat(23)})`,
      map: null,
      meta: { 'devup-ui': { generation: 1 } },
    })
    expect(await transform(main, ctx, BOX, file)).toBe(null)
    main.closeBundle?.()
  })

  it('extracts compiled MDX after the MDX plugin', async () => {
    const { main, mdx } = plugins()
    const { ctx } = context()
    await main.buildStart?.call(ctx, {})
    const file = join(root, 'src/page.mdx')
    expect(await transform(mdx, ctx, BOX, join(root, 'src/App.tsx'))).toBe(null)
    expect((await transform(mdx, ctx, BOX, `${file}?x`))?.code).toContain(
      'className=',
    )
    main.closeBundle?.()
  })

  it('compiles cached modules again once the theme changed', async () => {
    write({ 'devup.json': '{}' })
    const { main } = plugins()
    const { ctx } = context(true)
    await main.buildStart?.call(ctx, {})
    const check = (meta: Record<string, unknown>) =>
      main.shouldTransformCachedModule?.({ id: 'a.tsx', meta })
    expect(check({})).toBe(false)
    expect(check({ 'devup-ui': null })).toBe(false)
    expect(check({ 'devup-ui': { generation: 'x' } })).toBe(false)
    expect(check({ 'devup-ui': { generation: 1 } })).toBe(false)
    await main.watchChange?.(join(root, 'devup.json'), { event: 'update' })
    expect(check({ 'devup-ui': { generation: 1 } })).toBe(true)
    expect(check({ 'devup-ui': { generation: 2 } })).toBe(false)
    main.closeWatcher?.()
  })
})

describe('watchChange', () => {
  it('reloads the theme when devup.json or its Tailwind CSS changes', async () => {
    write({
      'devup.json': JSON.stringify({ tailwind: { css: 'app.css' } }),
      'app.css': '@theme { --color-brand: #123456; }',
    })
    const load = spyOn(pluginUtils, 'loadDevupConfig')
    try {
      const { main } = plugins()
      const { ctx } = context(true)
      await main.buildStart?.call(ctx, {})
      expect(load).toHaveBeenCalledTimes(1)
      await main.watchChange?.(join(root, 'app.css'), { event: 'update' })
      expect(load).toHaveBeenCalledTimes(2)
      rmSync(join(root, 'app.css'))
      await main.watchChange?.(join(root, 'app.css'), { event: 'delete' })
      await main.watchChange?.(join(root, 'other.ts'), { event: 'update' })
      expect(load).toHaveBeenCalledTimes(2)
      main.closeWatcher?.()
    } finally {
      load.mockRestore()
    }
  })

  it('forgets the styles of a deleted module', async () => {
    write({ 'src/App.tsx': BOX })
    const { main } = plugins()
    const { ctx, emitted, imports } = context(true)
    await main.buildStart?.call(ctx, {})
    const file = join(root, 'src/App.tsx')
    await transform(main, ctx, BOX, file)
    imports.set(file, ['\0devup-ui-sheet:devup-ui-0'])
    const bundle: Record<string, OutputFileLike> = {
      'app.js': { type: 'chunk', name: 'app', moduleIds: [file] },
    }
    main.generateBundle?.call(ctx, {}, bundle)
    expect(emitted[1].source).toContain('background:red')
    await main.watchChange?.(`${file}?query`, { event: 'delete' })
    main.generateBundle?.call(ctx, {}, bundle)
    expect(emitted[3].source).not.toContain('background:red')
    main.closeWatcher?.()
  })
})

describe('output', () => {
  async function extracted(options: Partial<DevupUIRollupPluginOptions>) {
    write({
      'src/A.tsx': BOX,
      'src/B.tsx': `import { Box } from '@devup-ui/react'
export const B = () => <Box color="blue" />
`,
    })
    const { main } = plugins(options)
    const { ctx, emitted, imports } = context()
    await main.buildStart?.call(ctx, {})
    for (const name of ['A', 'B']) {
      const file = join(root, `src/${name}.tsx`)
      const result = await transform(
        main,
        ctx,
        readFileSync(file, 'utf-8'),
        file,
      )
      const ids = [
        ...(result?.code.matchAll(/import "([^"]+)"/g) ?? []),
      ].flatMap(([, source]) => {
        const id = (main.resolveId as Hooks['resolveId']).handler(source, file)
        return id ? [id] : []
      })
      imports.set(file, ids)
    }
    return { main, ctx, emitted }
  }

  it('emits one stylesheet with every style in singleCss mode', async () => {
    const { main, ctx, emitted } = await extracted({ singleCss: true })
    main.generateBundle?.call(ctx, {}, {})
    expect(emitted.map(({ name }) => name)).toEqual(['devup-ui.css'])
    expect(emitted[0].source).toContain('background:red')
    expect(emitted[0].source).toContain('color:blue')
    main.closeBundle?.()
  })

  it('emits the shared stylesheet and one for each chunk', async () => {
    const { main, ctx, emitted } = await extracted({})
    const bundle: Record<string, OutputFileLike> = {
      'a.js': {
        type: 'chunk',
        name: 'a',
        moduleIds: [join(root, 'src/A.tsx'), 'unknown'],
      },
      'b.js': {
        type: 'chunk',
        name: 'b',
        moduleIds: [join(root, 'src/B.tsx'), join(root, 'src/A.tsx')],
      },
      'empty.js': { type: 'chunk', name: 'empty', moduleIds: ['unknown'] },
      'logo.svg': { type: 'asset' },
    }
    main.generateBundle?.call(ctx, {}, bundle)
    expect(emitted.map(({ name }) => name)).toEqual([
      'devup-ui.css',
      'a.css',
      'b.css',
    ])
    expect(emitted[1].source).toContain('background:red')
    expect(emitted[1].source).not.toContain('color:blue')
    expect(emitted[2].source).toContain('background:red')
    expect(emitted[2].source).toContain('color:blue')
    expect(emitted[2].source.match(/\/\*! devup-ui/g)).toHaveLength(1)
    main.closeBundle?.()
  })

  it('emits nothing in library mode', async () => {
    const { main, ctx, emitted } = await extracted({ extractCss: false })
    main.generateBundle?.call(ctx, {}, {})
    expect(emitted).toEqual([])
    expect(main.renderChunk?.call(ctx, 'x', { modules: {} })).toBe(null)
    main.closeBundle?.()
  })

  it('drops unselected component markers from a one-shot build only', async () => {
    const markers = spyOn(pluginUtils, 'createChunkMarkers')
    try {
      const { main } = plugins()
      const chunkMarkers = markers.mock.results[0].value as ReturnType<
        typeof pluginUtils.createChunkMarkers
      >
      const render = spyOn(chunkMarkers, 'renderChunk').mockReturnValue(null)
      const once = context()
      await main.buildStart?.call(once.ctx, {})
      main.renderChunk?.call(once.ctx, 'code', { modules: {} })
      expect(render).toHaveBeenCalledTimes(1)
      main.closeBundle?.()
      const watch = context(true)
      await main.buildStart?.call(watch.ctx, {})
      expect(main.renderChunk?.call(watch.ctx, 'code', { modules: {} })).toBe(
        null,
      )
      expect(render).toHaveBeenCalledTimes(1)
      main.closeWatcher?.()
    } finally {
      markers.mockRestore()
    }
  })

  it('ends the build when it fails or closes', async () => {
    const end = mock(() => {})
    const begin = spyOn(pluginUtils, 'beginBuild').mockReturnValue(end)
    try {
      const { main } = plugins()
      const { ctx } = context()
      await main.buildStart?.call(ctx, {})
      main.buildEnd?.()
      expect(end).not.toHaveBeenCalled()
      main.buildEnd?.(new Error('failed'))
      expect(end).toHaveBeenCalledTimes(1)
      await main.buildStart?.call(ctx, {})
      main.closeBundle?.()
      expect(end).toHaveBeenCalledTimes(2)
      main.closeBundle?.()
      expect(end).toHaveBeenCalledTimes(2)
    } finally {
      begin.mockRestore()
    }
  })
})
