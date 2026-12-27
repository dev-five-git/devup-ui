import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import * as fs from 'node:fs'
import * as fsPromises from 'node:fs/promises'
import * as os from 'node:os'
import * as nodePath from 'node:path'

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
import type { Plugin, ViteBuilder } from 'vite'

import { DevupUI } from '../plugin'
import { withHookHandlers } from './hook-handlers'

const wasm = pluginUtils.loadCompiler('wasm')

describe('shorthand creation boundary', () => {
  it.each([undefined, 'native', 'wasm'] as const)(
    'passes engine=%s to the selector',
    (engine) => {
      using selection = spyOn(pluginUtils, 'loadCompiler').mockReturnValue(wasm)
      // When
      const [plugin] = DevupUI(
        engine === undefined ? undefined : { engine },
      ) as unknown as [ViteTestPlugin]
      try {
        // Then
        expect(selection.mock.calls).toEqual([[engine]])
      } finally {
        plugin.closeBundle()
      }
    },
  )

  it('registers canonical targets when the plugin is created', () => {
    const registration = spyOn(wasm, 'registerShorthands').mockReturnValue(
      undefined,
    )
    try {
      createPlugin({ shorthands: { bgx: ['backgroundColor', 'py', '--Gap'] } })
      expect(registration.mock.calls).toEqual([
        [
          {
            bgx: ['background-color', 'padding-top', 'padding-bottom', '--Gap'],
          },
        ],
      ])
    } finally {
      registration.mockRestore()
    }
  })

  it('rejects a typo before registration when runtime options bypass types', () => {
    using selection = spyOn(pluginUtils, 'loadCompiler')
    const registration = spyOn(wasm, 'registerShorthands').mockReturnValue(
      undefined,
    )
    try {
      expect(() =>
        Reflect.apply(DevupUI, undefined, [
          { engine: 'invalid', shorthands: { bgx: ['backgroundColour'] } },
        ]),
      ).toThrow(pluginUtils.ShorthandConfigError)
      expect(registration).not.toHaveBeenCalled()
      expect(selection).not.toHaveBeenCalled()
    } finally {
      registration.mockRestore()
    }
  })

  it('reads StyleX under the styleResolution it is given, the default otherwise', () => {
    using resolution = spyOn(wasm, 'setStylexStyleResolution')
    createPlugin({
      stylex: { styleResolution: 'application-order' },
    }).closeBundle()
    createPlugin().closeBundle()
    expect(resolution.mock.calls).toEqual([
      ['application-order'],
      ['property-specificity'],
    ])
    wasm.setStylexStyleResolution(null)
  })

  it('rejects an unknown styleResolution before selecting a compiler', () => {
    using selection = spyOn(pluginUtils, 'loadCompiler')
    expect(() =>
      Reflect.apply(DevupUI, undefined, [
        { stylex: { styleResolution: 'last-wins' } },
      ]),
    ).toThrow(pluginUtils.StylexConfigError)
    expect(selection).not.toHaveBeenCalled()
  })
})

type CodeExtractResult = ReturnType<typeof wasm.codeExtract>
interface ConfigHookMeta {
  viteVersion?: string
  rollupVersion?: string
  rolldownVersion?: string
}
interface CodeSplittingGroup {
  debugName?: string
  name: (id: string) => string | null
  minSize?: number
  minShareCount?: number
}
interface ViteOutputOptions {
  manualChunks?: (id: string, code: string) => string | undefined
  codeSplitting?: { groups?: CodeSplittingGroup[] }
}
interface ViteConfig {
  build?: {
    rollupOptions?: { output?: ViteOutputOptions }
    rolldownOptions?: { output?: ViteOutputOptions }
  }
  optimizeDeps?: { exclude?: string[] }
  ssr?: { noExternal?: RegExp[] }
  define?: Record<string, string>
}

interface HotUpdateEnvironment {
  config: { consumer: 'client' | 'server' }
  moduleGraph: {
    invalidateModule: (...args: unknown[]) => void
    getModulesByFile: (file: string) => Set<object> | undefined
  }
  hot: { send: (...args: unknown[]) => void }
}

interface ViteTestPlugin {
  environment?: {
    name: string
    config: {
      consumer: 'client' | 'server'
      build?: { write?: boolean }
    }
  }
  name: string
  sharedDuringBuild: true
  enforce: 'pre'
  apply: () => boolean
  closeBundle: () => void
  buildApp: NonNullable<Plugin['buildApp']>
  buildStart: NonNullable<Plugin['buildStart']>
  configureServer: NonNullable<Plugin['configureServer']>
  config: (
    this: { meta?: ConfigHookMeta } | void,
    userConfig?: ViteConfig,
  ) => ViteConfig
  configResolved: (config?: {
    command?: 'serve' | 'build'
    build?: { watch?: object | null }
    isProduction?: boolean
    root?: string
    plugins?: readonly object[]
  }) => Promise<void>
  watchChange: (id: string, change?: { event: string }) => Promise<void>
  hotUpdate: (
    this: { environment: HotUpdateEnvironment },
    options: { file: string; modules: object[]; timestamp: number },
  ) => Promise<unknown[] | undefined>
  handleHotUpdate: (context: {
    file: string
    server: {
      moduleGraph: {
        invalidateModule: (...args: unknown[]) => void
        getModulesByFile: (file: string) => Set<object> | undefined
        idToModuleMap?: ReadonlyMap<string, object>
      }
      ws: { send: (...args: unknown[]) => void }
    }
    modules: object[]
    timestamp: number
  }) => Promise<unknown[] | undefined>
  load: (id: string) => string | undefined
  renderChunk: (
    this: { warn(message: string): void },
    code: string,
    chunk: { modules: Record<string, { code: string | null }> },
  ) => { code: string } | null
  transform: (
    this: {
      environment?: {
        name: string
        config: {
          consumer: 'client' | 'server'
          build?: { write?: boolean }
        }
      }
    },
    code: string,
    id: string,
  ) => Promise<{ code: string } | undefined>
  generateBundle: (
    this: {
      environment?: {
        name: string
        config: {
          consumer: 'client' | 'server'
          build?: { write?: boolean }
        }
      }
    },
    options: object,
    bundle: Record<
      string,
      {
        source?: string
        name: string
        viteMetadata?: { importedCss?: Set<string> }
      }
    >,
  ) => Promise<void>
  resolveId: (source: string, importer?: string) => string | undefined
  outputOptions: (options: {
    assetFileNames?: string | ((info: AssetNameInfo) => string)
    entryFileNames?: string
  }) =>
    | {
        assetFileNames: (info: AssetNameInfo) => string
        entryFileNames?: string
      }
    | undefined
}

interface AssetNameInfo {
  name?: string
  names?: string[]
}

interface ViteTestRestorePlugin {
  name: string
  sharedDuringBuild: true
  apply: 'build'
  generateBundle: {
    order: 'post'
    handler: (options: object, bundle: Record<string, object>) => void
  }
}

function createCodeExtractResult(
  overrides: Partial<CodeExtractResult> = {},
): CodeExtractResult {
  const free = mock()
  return {
    css: 'css code',
    code: 'code',
    cssFile: 'devup-ui.css',
    map: undefined,
    updatedBaseStyle: false,
    dependencies: [],
    free,
    [Symbol.dispose]: free,
    ...overrides,
  }
}

const activePlugins: ViteTestPlugin[] = []

function createPlugins(
  options?: Parameters<typeof DevupUI>[0],
): [ViteTestPlugin, ViteTestRestorePlugin] {
  const plugins = DevupUI({ engine: 'wasm', ...options }) as unknown as [
    ViteTestPlugin,
    ViteTestRestorePlugin,
  ]
  withHookHandlers(plugins[0])
  activePlugins.push(plugins[0])
  return plugins
}

function createPlugin(options?: Parameters<typeof DevupUI>[0]): ViteTestPlugin {
  return createPlugins(options)[0]
}

const ROLLUP_META: ConfigHookMeta = {
  viteVersion: '7.1.14',
  rollupVersion: '4.52.5',
}
const ROLLDOWN_META: ConfigHookMeta = {
  viteVersion: '8.2.2',
  rollupVersion: '4.52.5',
  rolldownVersion: '1.2.5',
}
const ROLLDOWN_VITE_META: ConfigHookMeta = {
  viteVersion: '7.1.14',
  rollupVersion: '4.52.5',
  rolldownVersion: '1.2.5',
}

function callConfig(
  plugin: ViteTestPlugin,
  meta?: ConfigHookMeta,
  userConfig?: ViteConfig,
): ViteConfig {
  return plugin.config.call(meta ? { meta } : undefined, userConfig)
}

const { basename, join, resolve, relative: originalRelative } = nodePath

let existsSyncSpy: ReturnType<typeof spyOn>
let mkdirSpy: ReturnType<typeof spyOn>
let readFileSpy: ReturnType<typeof spyOn>
let writeFileSpy: ReturnType<typeof spyOn>
let relativeSpy: ReturnType<typeof spyOn>
let codeExtractSpy: ReturnType<typeof spyOn>
let getCssSpy: ReturnType<typeof spyOn>
let getDefaultThemeSpy: ReturnType<typeof spyOn>
let getThemeInterfaceSpy: ReturnType<typeof spyOn>
let registerThemeSpy: ReturnType<typeof spyOn>
let setDebugSpy: ReturnType<typeof spyOn>
let setPrefixSpy: ReturnType<typeof spyOn>
let consoleErrorSpy: ReturnType<typeof spyOn>

beforeEach(() => {
  existsSyncSpy = spyOn(fs, 'existsSync').mockReturnValue(false)
  mkdirSpy = spyOn(fsPromises, 'mkdir').mockResolvedValue(undefined)
  readFileSpy = spyOn(fsPromises, 'readFile').mockResolvedValue('{}')
  writeFileSpy = spyOn(fsPromises, 'writeFile').mockResolvedValue(undefined)
  relativeSpy = spyOn(nodePath, 'relative').mockImplementation(
    (from: string, to: string) => originalRelative(from, to),
  )
  codeExtractSpy = spyOn(wasm, 'codeExtract').mockImplementation(() =>
    createCodeExtractResult(),
  )
  getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('css code')
  getDefaultThemeSpy = spyOn(wasm, 'getDefaultTheme').mockReturnValue('default')
  getThemeInterfaceSpy = spyOn(wasm, 'getThemeInterface').mockReturnValue(
    'interface code',
  )
  registerThemeSpy = spyOn(wasm, 'registerTheme').mockReturnValue(undefined)
  setDebugSpy = spyOn(wasm, 'setDebug').mockReturnValue(undefined)
  setPrefixSpy = spyOn(wasm, 'setPrefix').mockReturnValue(undefined)
  consoleErrorSpy = spyOn(console, 'error').mockReturnValue(undefined)
})

afterEach(() => {
  for (const plugin of activePlugins.splice(0)) plugin.closeBundle()
  existsSyncSpy.mockRestore()
  mkdirSpy.mockRestore()
  readFileSpy.mockRestore()
  writeFileSpy.mockRestore()
  relativeSpy.mockRestore()
  codeExtractSpy.mockRestore()
  getCssSpy.mockRestore()
  getDefaultThemeSpy.mockRestore()
  getThemeInterfaceSpy.mockRestore()
  registerThemeSpy.mockRestore()
  setDebugSpy.mockRestore()
  setPrefixSpy.mockRestore()
  consoleErrorSpy.mockRestore()
})

describe('project root', () => {
  const written = () => writeFileSpy.mock.calls.map(([path]) => String(path))

  it("resolves the relative options against Vite's root", async () => {
    const root = resolve('apps', 'web')
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build', root })

    expect(written()).toContain(join(root, 'df', '.gitignore'))
    expect(written()).toContain(join(root, 'df', 'theme.d.ts'))
    expect(written()).toContain(join(root, 'df', 'devup-ui', 'devup-ui.css'))
    expect(
      plugin.resolveId('./df/devup-ui/devup-ui.css', join(root, 'main.tsx')),
    ).toBe(join(root, 'df', 'devup-ui', 'devup-ui.css'))
  })

  it('resolves relative user paths against the root', async () => {
    const root = resolve('apps', 'web')
    const devupFile = join(root, 'theme', 'devup.json')
    existsSyncSpy.mockImplementation((path: string) => path === devupFile)
    const plugin = createPlugin({
      devupFile: 'theme/devup.json',
      distDir: 'out',
      cssDir: 'out/css',
    })
    await plugin.configResolved({ command: 'build', root })

    expect(readFileSpy).toHaveBeenCalledWith(devupFile, 'utf-8')
    expect(written()).toContain(join(root, 'out', '.gitignore'))
    expect(written()).toContain(join(root, 'out', 'css', 'devup-ui.css'))
  })

  it('keeps the paths as given when the root is the cwd', async () => {
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build', root: process.cwd() })

    expect(written()).toContain(join('df', '.gitignore'))
    expect(written()).toContain(resolve('df', 'devup-ui', 'devup-ui.css'))
  })

  it('falls back to the devup.json of the cwd with a warning', async () => {
    const warn = spyOn(console, 'warn').mockReturnValue(undefined)
    const cwdFile = resolve('devup.json')
    existsSyncSpy.mockImplementation((path: string) => path === cwdFile)
    try {
      const root = resolve('apps', 'vite-fallback')
      await createPlugin().configResolved({ command: 'build', root })

      expect(readFileSpy).toHaveBeenCalledWith(cwdFile, 'utf-8')
      expect(written()).toContain(join(root, 'df', '.gitignore'))
      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).toContain('devupFile')
    } finally {
      warn.mockRestore()
    }
  })
})

describe('devupUIVitePlugin', () => {
  it('releases extracted Output before publishing CSS while retaining its result', async () => {
    // Given
    const plugin = createPlugin()
    const output = createCodeExtractResult()
    codeExtractSpy.mockReturnValueOnce(output)
    writeFileSpy.mockImplementationOnce(async () => {
      expect(output.free).toHaveBeenCalledTimes(1)
    })
    // When
    const result = await plugin.transform('source', 'source.tsx')
    // Then
    expect(result).toEqual({ code: 'code', map: undefined })
    expect(writeFileSpy).toHaveBeenCalledTimes(1)
    expect(output.free).toHaveBeenCalledTimes(1)
  })

  it('drops unselected component markers only from one-shot production chunks', async () => {
    // Given
    const plugin = createPlugin()
    codeExtractSpy.mockReturnValueOnce(
      createCodeExtractResult({ givenMarkers: ['a--a'], selectedMarkers: [] }),
    )
    const context = { warn: mock() }
    const chunk = { modules: {} }
    // When
    await plugin.configResolved({ command: 'build', isProduction: true })
    await plugin.buildStart.call({ addWatchFile: mock() } as never)
    await plugin.transform('source', 'source.tsx')
    const production = plugin.renderChunk.call(context, 'f("a--a")', chunk)
    await plugin.configResolved({ command: 'build', isProduction: false })
    const development = plugin.renderChunk.call(context, 'f("a--a")', chunk)
    // Then
    expect(production?.code).toBe('f("")')
    expect(development).toBeNull()
    expect(context.warn).not.toHaveBeenCalled()
  })

  it('renders chunks untouched without CSS extraction', async () => {
    const plugin = createPlugin({ extractCss: false })
    await plugin.configResolved({ command: 'build', isProduction: true })
    expect(
      plugin.renderChunk.call({ warn: mock() }, 'f("a--a")', { modules: {} }),
    ).toBeNull()
  })

  it('should apply default options', () => {
    const plugin = createPlugin({})
    expect(plugin).toEqual({
      name: 'devup-ui',
      sharedDuringBuild: true,
      closeBundle: expect.any(Function),
      config: expect.any(Function),
      load: expect.any(Function),
      watchChange: expect.any(Function),
      handleHotUpdate: expect.any(Function),
      hotUpdate: expect.any(Function),
      enforce: 'pre',
      transform: expect.any(Function),
      renderChunk: expect.any(Function),
      apply: expect.any(Function),
      outputOptions: expect.any(Function),
      generateBundle: expect.any(Function),
      configResolved: expect.any(Function),
      buildApp: expect.any(Function),
      configureServer: expect.any(Function),
      buildStart: expect.any(Function),
      resolveId: expect.any(Function),
    })
    expect(plugin.apply()).toBe(true)
  })

  it.each(
    globalThis.createTestMatrix({
      debug: [true, false],
      extractCss: [true, false],
    }),
  )('should apply options', async (options) => {
    const plugin = createPlugin(options)
    await plugin.configResolved()
    expect(setDebugSpy).toHaveBeenCalledWith(options.debug)
    if (options.extractCss) {
      expect(
        callConfig(
          plugin,
          ROLLUP_META,
        ).build?.rollupOptions?.output?.manualChunks?.('devup-ui.css', 'code'),
      ).toEqual('devup-ui.css')

      expect(
        callConfig(
          plugin,
          ROLLUP_META,
        ).build?.rollupOptions?.output?.manualChunks?.('other.css', 'code'),
      ).toEqual(undefined)

      expect(
        callConfig(
          plugin,
          ROLLDOWN_META,
        ).build?.rolldownOptions?.output?.codeSplitting?.groups?.[0]?.name(
          'devup-ui.css',
        ),
      ).toEqual('devup-ui.css')

      expect(
        callConfig(
          plugin,
          ROLLDOWN_META,
        ).build?.rolldownOptions?.output?.codeSplitting?.groups?.[0]?.name(
          'other.css',
        ),
      ).toBeNull()
    } else {
      expect(callConfig(plugin, ROLLUP_META).build).toBeUndefined()
      expect(callConfig(plugin, ROLLDOWN_META).build).toBeUndefined()
    }
  })

  describe('devup css chunk merging', () => {
    const devupCssIds = [
      'devup-ui.css',
      'devup-ui-0.css',
      'devup-ui-12.css',
      join('/p', 'df', 'devup-ui', 'devup-ui-3.css'),
      `${join('/p', 'df', 'devup-ui', 'devup-ui.css')}?t=1730000000000`,
    ]
    const otherIds = [
      'other.css',
      'devup-ui.js',
      'my-devup-ui-styles.css',
      'my-devup-ui.css',
      'vendor-devup-ui.css',
      'vendor-devup-ui-3.css',
      join('/p', 'src', 'app.tsx'),
    ]

    function rolldownGroup(meta: ConfigHookMeta) {
      const build = callConfig(createPlugin({}), meta).build
      const groups =
        build?.rolldownOptions?.output?.codeSplitting?.groups ??
        build?.rollupOptions?.output?.codeSplitting?.groups
      expect(groups).toHaveLength(1)
      return groups![0]!
    }

    it('names every devup css module after its own file on rollup', () => {
      const manualChunks = callConfig(createPlugin({}), ROLLUP_META).build
        ?.rollupOptions?.output?.manualChunks
      for (const id of devupCssIds) {
        expect(manualChunks?.(id, 'code')).toEqual(basename(id).split('?')[0])
      }
      for (const id of otherIds) {
        expect(manualChunks?.(id, 'code')).toBeUndefined()
      }
    })

    it('names every devup css module after its own file on rolldown', () => {
      const group = rolldownGroup(ROLLDOWN_META)
      for (const id of devupCssIds) {
        expect(group.name(id)).toEqual(basename(id).split('?')[0])
      }
      for (const id of otherIds) {
        expect(group.name(id)).toBeNull()
      }
    })

    it('opts the group out of a framework minSize / minShareCount fallback', () => {
      // Framework plugins set `codeSplitting.minSize` (vinext uses 10_000 for
      // its client environment); without an explicit per-group value that
      // fallback folds the devup css chunks back into every route chunk.
      const group = rolldownGroup(ROLLDOWN_META)
      expect(group.debugName).toBe('devup-ui-css')
      expect(group.minSize).toBe(0)
      expect(group.minShareCount).toBe(1)
    })

    const chunkingCases: [
      string,
      ConfigHookMeta | undefined,
      'manualChunks' | 'codeSplitting',
    ][] = [
      ['rollup', ROLLUP_META, 'manualChunks'],
      ['rolldown on vite 8', ROLLDOWN_META, 'codeSplitting'],
      ['rolldown on vite 7', ROLLDOWN_VITE_META, 'codeSplitting'],
      ['unknown bundler', undefined, 'manualChunks'],
      [
        'rolldown without a vite version',
        { rolldownVersion: '1.2.5' },
        'codeSplitting',
      ],
    ]

    it.each(chunkingCases)(
      'picks the %s chunking option',
      (_name, meta, expected) => {
        const build = callConfig(createPlugin({}), meta).build
        // Vite drops one of the two when a plugin returns both.
        expect(build?.rollupOptions && build?.rolldownOptions).toBeFalsy()
        const output =
          build?.rolldownOptions?.output ?? build?.rollupOptions?.output
        expect(output?.manualChunks !== undefined).toBe(
          expected === 'manualChunks',
        )
        expect(output?.codeSplitting !== undefined).toBe(
          expected === 'codeSplitting',
        )
      },
    )

    const optionKeyCases: [string, ConfigHookMeta, boolean][] = [
      ['vite 8', ROLLDOWN_META, true],
      ['rolldown-vite on vite 7', ROLLDOWN_VITE_META, false],
    ]

    it.each(optionKeyCases)(
      'puts rolldown options under the right key on %s',
      (_name, meta, usesRolldownOptions) => {
        const build = callConfig(createPlugin({}), meta).build
        expect(build?.rolldownOptions !== undefined).toBe(usesRolldownOptions)
        expect(build?.rollupOptions !== undefined).toBe(!usesRolldownOptions)
      },
    )

    it('chains the user manualChunks instead of replacing it', () => {
      const userManualChunks = mock((id: string) =>
        id === 'vendor.js' ? 'vendor' : undefined,
      )
      const output = callConfig(createPlugin({}), ROLLUP_META, {
        build: {
          rollupOptions: { output: { manualChunks: userManualChunks } },
        },
      }).build?.rollupOptions?.output

      expect(output?.manualChunks?.('devup-ui.css', 'code')).toEqual(
        'devup-ui.css',
      )
      expect(output?.manualChunks?.('vendor.js', 'code')).toEqual('vendor')
      expect(output?.manualChunks?.('other.js', 'code')).toBeUndefined()
      expect(userManualChunks).not.toHaveBeenCalledWith('devup-ui.css', 'code')
    })

    it('reads the user manualChunks from the array form of output', () => {
      const userManualChunks = mock(() => 'vendor')
      const output = callConfig(createPlugin({}), ROLLUP_META, {
        build: {
          rollupOptions: {
            output: [{ manualChunks: userManualChunks }] as never,
          },
        },
      }).build?.rollupOptions?.output

      expect(output?.manualChunks?.('devup-ui.css', 'code')).toEqual(
        'devup-ui.css',
      )
      expect(output?.manualChunks?.('vendor.js', 'code')).toEqual('vendor')
    })

    it.each([
      ['no user output', {} as ViteConfig],
      [
        'a non-function manualChunks',
        {
          build: {
            rollupOptions: { output: { manualChunks: { a: ['b'] } as never } },
          },
        } as ViteConfig,
      ],
    ])('tolerates %s', (_name, userConfig) => {
      const output = callConfig(createPlugin({}), ROLLUP_META, userConfig).build
        ?.rollupOptions?.output
      expect(output?.manualChunks?.('devup-ui.css', 'code')).toEqual(
        'devup-ui.css',
      )
      expect(output?.manualChunks?.('other.js', 'code')).toBeUndefined()
    })
  })

  describe('deterministic file numbering', () => {
    const collectNumberedFiles = pluginUtils.collectNumberedFiles
    const seedFileMap = wasm.seedFileMap
    let collectSpy: ReturnType<typeof spyOn>
    let seedFileMapSpy: ReturnType<typeof spyOn>

    beforeEach(() => {
      collectSpy = spyOn(pluginUtils, 'collectNumberedFiles')
      seedFileMapSpy = spyOn(wasm, 'seedFileMap').mockReturnValue(undefined)
    })

    afterEach(() => {
      collectSpy.mockRestore()
      seedFileMapSpy.mockRestore()
    })

    function onlyDirs(...dirs: string[]) {
      const wanted = new Set(dirs.map((d) => resolve('/p', d)))
      existsSyncSpy.mockImplementation((path: string) => wanted.has(path))
    }

    it('numbers the files the scan finds, in the order it returns them', async () => {
      onlyDirs('src', 'app')
      collectSpy.mockReturnValue(['/p/app/page.tsx', '/p/src/b.tsx'])

      await createPlugin({ include: ['@acme/ui'] }).configResolved({
        root: '/p',
      })

      expect(collectSpy).toHaveBeenCalledWith({
        roots: [resolve('/p', 'src'), resolve('/p', 'app')],
        include: ['@acme/ui'],
        cwd: '/p',
        importAliases: {
          '@emotion/react': null,
          '@emotion/styled': 'styled',
          '@emotion/css': null,
          'styled-components': 'styled',
          '@vanilla-extract/css': null,
          '@vanilla-extract/css-utils': null,
        },
        needles: expect.arrayContaining([
          '@devup-ui/react',
          '@stylexjs/stylex',
        ]),
      })
      expect(seedFileMapSpy).toHaveBeenCalledWith([
        '/p/app/page.tsx',
        '/p/src/b.tsx',
      ])
    })

    // A framework plugin resolves the config once per environment. Seeding
    // keeps the numbers files hold, so a second pass numbers only new files.
    it('seeds again on a second configResolved', async () => {
      onlyDirs('src')
      collectSpy.mockReturnValue(['/p/src/a.tsx'])
      const plugin = createPlugin({})

      await plugin.configResolved({ root: '/p' })
      await plugin.configResolved({ root: '/p' })

      expect(seedFileMapSpy).toHaveBeenCalledTimes(2)
    })

    it('leaves numbering alone when there is nothing to number', async () => {
      onlyDirs()
      collectSpy.mockReturnValue([])
      await createPlugin({}).configResolved({ root: '/p' })
      expect(seedFileMapSpy).not.toHaveBeenCalled()
    })

    it('keeps building when the scan fails, and says what numbering loses', async () => {
      onlyDirs('src')
      collectSpy.mockImplementation(() => {
        throw new Error('scan boom')
      })
      const warn = spyOn(console, 'warn').mockImplementation(() => {})

      try {
        await createPlugin({}).configResolved({ root: '/p' })

        expect(seedFileMapSpy).not.toHaveBeenCalled()
        expect(warn).toHaveBeenCalledWith(
          '[devup-ui] Vite file numbering failed: scan boom. Stylesheet file numbers follow the order Vite transforms files in, so they can differ between builds of the same source.',
        )
      } finally {
        warn.mockRestore()
      }
    })

    describe('source collection before seeding', () => {
      let listSourceFilesSpy: ReturnType<typeof spyOn>
      let readFileSyncSpy: ReturnType<typeof spyOn>

      beforeEach(() => {
        collectSpy.mockImplementation(collectNumberedFiles)
        listSourceFilesSpy = spyOn(pluginUtils, 'listSourceFiles')
        readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue(
          "import { Box } from '@devup-ui/react'",
        )
      })

      afterEach(() => {
        listSourceFilesSpy.mockRestore()
        readFileSyncSpy.mockRestore()
      })

      it('numbers files by sorted path, not by transform arrival order', async () => {
        onlyDirs('src')
        listSourceFilesSpy.mockReturnValue([
          '/p/src/z.tsx',
          '/p/src/a.tsx',
          '/p/src/m.tsx',
        ])

        await createPlugin({}).configResolved({ root: '/p' })

        expect(seedFileMapSpy).toHaveBeenCalledWith([
          '/p/src/a.tsx',
          '/p/src/m.tsx',
          '/p/src/z.tsx',
        ])
      })

      it('normalizes windows separators to match vite module ids', async () => {
        onlyDirs('src')
        listSourceFilesSpy.mockReturnValue(['C:\\p\\src\\a.tsx'])

        await createPlugin({}).configResolved({ root: '/p' })

        expect(seedFileMapSpy).toHaveBeenCalledWith(['C:/p/src/a.tsx'])
      })

      it('leaves an already-populated map alone on a second configResolved', async () => {
        onlyDirs('src')
        listSourceFilesSpy.mockReturnValue(['/p/src/a.tsx'])
        const previousMap = wasm.exportFileMap()
        const existingMap = {
          '/p/src/a.tsx': 0,
          '/monorepo/packages/ui/X.tsx': 1,
        }
        seedFileMapSpy.mockImplementation(seedFileMap)
        const plugin = createPlugin({})
        wasm.importFileMap(existingMap)
        try {
          await plugin.configResolved({ root: '/p' })
          await plugin.configResolved({ root: '/p' })

          expect(seedFileMapSpy).toHaveBeenCalledTimes(2)
          expect(JSON.parse(wasm.exportFileMap())).toEqual(existingMap)
        } finally {
          wasm.importFileMap(JSON.parse(previousMap))
        }
      })

      it('scans app/ for App Router projects and dedupes across roots', async () => {
        onlyDirs('src', 'app')
        listSourceFilesSpy.mockImplementation((dir: string) =>
          dir === resolve('/p', 'app')
            ? ['/p/app/page.tsx', '/p/shared.tsx']
            : ['/p/src/b.tsx', '/p/shared.tsx'],
        )

        await createPlugin({}).configResolved({ root: '/p' })

        expect(listSourceFilesSpy).toHaveBeenCalledWith(resolve('/p', 'src'))
        expect(listSourceFilesSpy).toHaveBeenCalledWith(resolve('/p', 'app'))
        expect(seedFileMapSpy).toHaveBeenCalledWith([
          '/p/app/page.tsx',
          '/p/shared.tsx',
          '/p/src/b.tsx',
        ])
      })

      it.each([
        ['no conventional source dir exists', () => onlyDirs()],
        [
          'the source dir is empty',
          () => {
            onlyDirs('src')
            listSourceFilesSpy.mockReturnValue([])
          },
        ],
      ])('leaves numbering alone when %s', async (_name, setup) => {
        setup()

        await createPlugin({}).configResolved({ root: '/p' })

        expect(seedFileMapSpy).not.toHaveBeenCalled()
      })
    })
  })

  describe('deterministic css output', () => {
    it('creates the css dir before writing into it', async () => {
      const order: string[] = []
      existsSyncSpy.mockReturnValue(false)
      mkdirSpy.mockImplementation(async (dir: string) => {
        order.push(`mkdir:${dir}`)
        await new Promise((r) => setTimeout(r, 5))
        order.push(`mkdir-done:${dir}`)
        return undefined
      })
      writeFileSpy.mockImplementation(async (file: string) => {
        order.push(`write:${file}`)
        return undefined
      })

      await createPlugin({}).configResolved()

      const cssDir = resolve('df', 'devup-ui')
      const mkdirDone = order.indexOf(`mkdir-done:${cssDir}`)
      const wroteCss = order.indexOf(`write:${join(cssDir, 'devup-ui.css')}`)
      expect(mkdirDone).toBeGreaterThanOrEqual(0)
      expect(wroteCss).toBeGreaterThan(mkdirDone)
    })

    it('rewrites every devup css asset from the finished sheet', async () => {
      getCssSpy.mockImplementation(
        (fileNum: number | null) => `sheet:${fileNum}`,
      )
      const plugin = createPlugin({})
      const bundle = {
        'base.css': { source: 'stale', name: 'devup-ui.css' },
        'three.css': { source: 'stale', name: 'devup-ui-3.css' },
        'nested.css': { source: 'stale', name: 'assets/devup-ui-4.css' },
        'other.css': { source: 'keep', name: 'other.css' },
        'chunk.js': { name: 'devup-ui-9.css' },
      } as unknown as Record<string, { source: string; name: string }>

      await plugin.generateBundle({}, bundle)

      expect(bundle['base.css'].source).toEqual('sheet:null')
      expect(bundle['three.css'].source).toEqual('sheet:3')
      expect(bundle['nested.css'].source).toEqual('sheet:4')
      expect(bundle['other.css'].source).toEqual('keep')
      expect(bundle['chunk.js']).not.toHaveProperty('source')
    })

    it('builds an environment again once a sheet it emitted has grown', async () => {
      getCssSpy.mockReturnValue('a{}')
      const plugins = DevupUI({ engine: 'wasm' }) as unknown as [
        ViteTestPlugin,
        ViteTestRestorePlugin,
        unknown,
        { buildApp: { handler: (builder: ViteBuilder) => Promise<void> } },
      ]
      activePlugins.push(plugins[0])
      await plugins[0].generateBundle({}, {
        'base.css': { source: 'stale', name: 'devup-ui.css' },
      } as unknown as Record<string, { source: string; name: string }>)
      getCssSpy.mockReturnValue('a{}b{}')
      const client = { name: 'client', isBuilt: true }
      const build = mock(async () => {})

      await plugins[3].buildApp.handler({
        environments: { client },
        build,
      } as unknown as ViteBuilder)

      expect(build).toHaveBeenCalledWith(client)
    })

    it('leaves an app asset whose name merely ends in devup-ui.css alone', async () => {
      getCssSpy.mockImplementation(
        (fileNum: number | null) => `sheet:${fileNum}`,
      )
      const bundle = {
        'vendor.css': { source: 'app styles', name: 'vendor-devup-ui.css' },
      } as unknown as Record<string, { source: string; name: string }>

      await createPlugin({}).generateBundle({}, bundle)

      expect(bundle['vendor.css'].source).toEqual('app styles')
    })

    describe('asset file names', () => {
      const sheetHash = (sheet: string, length = 8) =>
        createHash('sha256').update(sheet).digest('base64url').slice(0, length)

      it('hashes a devup sheet from the finished sheet, not the loaded one', () => {
        getCssSpy.mockImplementation(
          (fileNum: number | null) => `sheet:${fileNum}`,
        )
        const plugin = createPlugin({})
        const output = plugin.outputOptions({
          assetFileNames: 'assets/[name]-[hash][extname]',
          entryFileNames: '[name].js',
        })

        expect(output?.entryFileNames).toBe('[name].js')
        expect(output?.assetFileNames({ names: ['devup-ui-3.css'] })).toBe(
          `assets/[name]-${sheetHash('sheet:3')}[extname]`,
        )
        expect(output?.assetFileNames({ names: ['devup-ui.css'] })).toBe(
          `assets/[name]-${sheetHash('sheet:null')}[extname]`,
        )
        expect(
          output?.assetFileNames({ names: ['other.css', 'devup-ui-4.css'] }),
        ).toBe(`assets/[name]-${sheetHash('sheet:4')}[extname]`)
      })

      it('changes the name when the finished sheet changes', () => {
        const plugin = createPlugin({})
        const output = plugin.outputOptions({})
        getCssSpy.mockReturnValue('.a{color:red}')
        const red = output?.assetFileNames({ names: ['devup-ui-0.css'] })
        getCssSpy.mockReturnValue('.a{color:green}')
        const green = output?.assetFileNames({ names: ['devup-ui-0.css'] })

        expect(red).toBe(`assets/[name]-${sheetHash('.a{color:red}')}[extname]`)
        expect(green).toBe(
          `assets/[name]-${sheetHash('.a{color:green}')}[extname]`,
        )
      })

      it('honors a hash length and a name function, and the legacy name', () => {
        getCssSpy.mockReturnValue('sheet')
        const plugin = createPlugin({})
        const output = plugin.outputOptions({
          assetFileNames: (info) =>
            `static/${info.name ?? 'none'}-[hash:12]-[hash][extname]`,
        })

        expect(output?.assetFileNames({ name: 'devup-ui-2.css' })).toBe(
          `static/devup-ui-2.css-${sheetHash('sheet', 12)}-${sheetHash('sheet')}[extname]`,
        )
      })

      it('leaves every other asset to the original option', () => {
        const plugin = createPlugin({})
        const output = plugin.outputOptions({
          assetFileNames: 'assets/[name]-[hash][extname]',
        })

        expect(output?.assetFileNames({ names: ['vendor-devup-ui.css'] })).toBe(
          'assets/[name]-[hash][extname]',
        )
        expect(output?.assetFileNames({})).toBe('assets/[name]-[hash][extname]')
        expect(getCssSpy).not.toHaveBeenCalled()
      })

      it('keeps the output options when css extraction is off', () => {
        const plugin = createPlugin({ extractCss: false })
        expect(plugin.outputOptions({})).toBeUndefined()
      })
    })

    it('ignores the load-time snapshot so output does not depend on module order', async () => {
      getCssSpy.mockReturnValue('early partial sheet')
      const plugin = createPlugin({})
      plugin.load('devup-ui.css')

      getCssSpy.mockReturnValue('final complete sheet')
      const bundle = { 'base.css': { source: '', name: 'devup-ui.css' } }
      await plugin.generateBundle({}, bundle)

      expect(bundle['base.css'].source).toEqual('final complete sheet')
    })

    describe('css forwarded from the server bundle by @vitejs/plugin-rsc', () => {
      interface Asset {
        type: 'asset'
        fileName: string
        source: string
        name: string
      }
      interface Chunk {
        type: 'chunk'
        fileName: string
        name: string
        viteMetadata?: { importedCss?: Set<string> }
      }
      type Output = Asset | Chunk
      type Bundle = Record<string, Output>

      const asset = (fileName: string, name: string): Asset => ({
        type: 'asset',
        fileName,
        source: 'stale',
        name,
      })
      const chunk = (fileName: string, css: string[]): Chunk => ({
        type: 'chunk',
        fileName,
        name: fileName,
        viteMetadata: { importedCss: new Set(css) },
      })
      const serverEnv = {
        environment: { name: 'rsc', config: { consumer: 'server' as const } },
      }
      const clientEnv = {
        environment: {
          name: 'client',
          config: { consumer: 'client' as const },
        },
      }
      const rscConfig = (bundles: Record<string, Bundle>) => ({
        plugins: [{ name: 'rsc:minimal', api: { manager: { bundles } } }],
      })

      /**
       * What plugin-rsc does in the client `generateBundle`: emit every CSS file
       * the server chunks import (under the asset's own fileName), then read the
       * very same imports as the server pages' CSS dependencies.
       */
      function forwardLikePluginRsc(rscBundle: Bundle) {
        const imported = Object.values(rscBundle).flatMap((output) =>
          output.type === 'chunk'
            ? [...(output.viteMetadata?.importedCss ?? [])]
            : [],
        )
        const emitted = [...new Set(imported)].map(
          (file) => rscBundle[file].fileName,
        )
        const dependencies = Object.fromEntries(
          Object.values(rscBundle).flatMap((output) =>
            output.type === 'chunk'
              ? [
                  [
                    output.fileName,
                    [...(output.viteMetadata?.importedCss ?? [])],
                  ],
                ]
              : [],
          ),
        )
        return { emitted, dependencies }
      }

      beforeEach(() => {
        getCssSpy.mockImplementation((fileNum: number | null) =>
          fileNum === null ? 'base sheet' : 'file sheet',
        )
      })

      it.each([
        {
          label: 'per-file css',
          singleCss: false,
          shared: ['base.css', 'file.css'],
        },
        { label: 'single css', singleCss: true, shared: ['base.css'] },
      ])(
        'keeps the server css dependencies and emits each file once ($label)',
        async ({ singleCss, shared }) => {
          const [plugin, restore] = createPlugins({ singleCss })
          const names: Record<string, string> = {
            'base.css': 'devup-ui.css',
            'file.css': 'devup-ui-3.css',
          }
          const serverBundle: Bundle = {
            'base.css': asset('base.css', names['base.css']),
            'file.css': asset('file.css', names['file.css']),
            'server-only.css': asset('server-only.css', 'server-only.css'),
            'page.js': chunk('page.js', [...shared, 'server-only.css']),
          }
          const clientBundle: Bundle = Object.fromEntries(
            shared.map((file) => [file, asset(file, names[file])]),
          )
          await plugin.configResolved(
            rscConfig({ rsc: serverBundle, client: clientBundle }),
          )

          await plugin.generateBundle.call(serverEnv, {}, serverBundle)
          await plugin.generateBundle.call(clientEnv, {}, clientBundle)
          const { emitted, dependencies } = forwardLikePluginRsc(serverBundle)

          expect(dependencies['page.js']).toEqual([
            ...shared,
            'server-only.css',
          ])
          expect(emitted).toHaveLength(new Set(emitted).size)
          expect(emitted.filter((name) => name in clientBundle)).toEqual([])
          expect(emitted).toContain('server-only.css')

          for (const name of emitted) clientBundle[name] = asset(name, name)
          restore.generateBundle.handler({}, clientBundle)

          expect(Object.keys(clientBundle).sort()).toEqual(
            [...shared, 'server-only.css'].sort(),
          )
          for (const file of shared) {
            expect(serverBundle[file].fileName).toBe(file)
          }
          expect(dependencies['page.js']).toEqual([
            ...(serverBundle['page.js'] as Chunk).viteMetadata!.importedCss!,
          ])
          expect(clientBundle['base.css']).toHaveProperty(
            'source',
            'base sheet',
          )
        },
      )

      it('undoes the stand-ins only once', async () => {
        const [plugin, restore] = createPlugins()
        const serverBundle: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
          'page.js': chunk('page.js', ['base.css']),
        }
        const clientBundle: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))
        await plugin.generateBundle.call(clientEnv, {}, clientBundle)
        expect(serverBundle['base.css'].fileName).not.toBe('base.css')

        restore.generateBundle.handler({}, clientBundle)
        expect(serverBundle['base.css'].fileName).toBe('base.css')

        serverBundle['base.css'].fileName = 'changed.css'
        restore.generateBundle.handler({}, clientBundle)
        expect(serverBundle['base.css'].fileName).toBe('changed.css')
      })

      it('leaves css the client does not emit to plugin-rsc as it is', async () => {
        const [plugin] = createPlugins()
        const serverBundle: Bundle = {
          'devup-ui-3.server.css': asset(
            'devup-ui-3.server.css',
            'devup-ui-3.css',
          ),
          'page.js': chunk('page.js', ['devup-ui-3.server.css']),
        }
        const clientBundle: Bundle = {
          'devup-ui-3.client.css': asset(
            'devup-ui-3.client.css',
            'devup-ui-3.css',
          ),
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))

        await plugin.generateBundle.call(clientEnv, {}, clientBundle)

        expect(forwardLikePluginRsc(serverBundle).emitted).toEqual([
          'devup-ui-3.server.css',
        ])
      })

      it('does not park a server entry that is not an asset', async () => {
        const [plugin] = createPlugins()
        const serverBundle: Bundle = {
          'shared.css': chunk('shared.css', []),
          'page.js': chunk('page.js', ['shared.css']),
          'plain.js': { type: 'chunk', fileName: 'plain.js', name: 'plain' },
        }
        const clientBundle: Bundle = {
          'shared.css': asset('shared.css', 'shared.css'),
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))

        await plugin.generateBundle.call(clientEnv, {}, clientBundle)

        expect(serverBundle['shared.css'].fileName).toBe('shared.css')
      })

      it('does not touch the client bundle the rsc plugin tracks', async () => {
        const [plugin] = createPlugins()
        const trackedClient: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
          'page.js': chunk('page.js', ['base.css']),
        }
        const clientBundle: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
        }
        await plugin.configResolved(rscConfig({ client: trackedClient }))

        await plugin.generateBundle.call(clientEnv, {}, clientBundle)

        expect(trackedClient['base.css'].fileName).toBe('base.css')
      })

      it.each([
        { label: 'no config', config: undefined },
        { label: 'no rsc plugin', config: { plugins: [{ name: 'other' }] } },
        {
          label: 'no api',
          config: { plugins: [{ name: 'rsc:minimal' }] },
        },
        {
          label: 'no manager bundles',
          config: { plugins: [{ name: 'rsc:minimal', api: { manager: {} } }] },
        },
      ])(
        'does nothing when plugin-rsc exposes no bundles ($label)',
        async ({ config }) => {
          const [plugin, restore] = createPlugins()
          const clientBundle: Bundle = {
            'base.css': asset('base.css', 'devup-ui.css'),
          }
          await plugin.configResolved(config)

          await plugin.generateBundle.call(clientEnv, {}, clientBundle)
          restore.generateBundle.handler({}, clientBundle)

          expect(Object.keys(clientBundle)).toEqual(['base.css'])
        },
      )

      // Hooks of one order run in plugin order: listed before the plugin
      // that forwards, a plugin of the normal phase would restore too early
      it('restores after the plugins of the normal phase', () => {
        const [, restore] = createPlugins()

        expect(restore.enforce).toBe('post')
        expect(restore.generateBundle.order).toBe('post')
      })

      it('ignores no-write analysis bundles', async () => {
        const [plugin] = createPlugins()
        const serverBundle: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
          'page.js': chunk('page.js', ['base.css']),
        }
        const clientBundle: Bundle = {
          'base.css': asset('base.css', 'devup-ui.css'),
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))

        await plugin.generateBundle.call(
          {
            environment: {
              name: 'client',
              config: { consumer: 'client', build: { write: false } },
            },
          },
          {},
          clientBundle,
        )

        expect(serverBundle['base.css'].fileName).toBe('base.css')
      })

      it('does not forward server css that the client already emits', async () => {
        const [plugin, restore] = createPlugins({})
        const base = asset('base.css', 'devup-ui.css')
        const file = asset('file.css', 'devup-ui-3.css')
        const entry = chunk('entry.js', [
          'base.css',
          'file.css',
          'server-only.css',
        ])
        const serverBundle: Bundle = {
          'base.css': base,
          'file.css': file,
          'server-only.css': asset('server-only.css', 'server-only.css'),
          'entry.js': entry,
        }
        const clientBase = asset('base.css', 'devup-ui.css')
        const clientFile = asset('file.css', 'devup-ui-3.css')
        const clientBundle: Bundle = {
          'base.css': clientBase,
          'file.css': clientFile,
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))

        await plugin.generateBundle.call(serverEnv, {}, serverBundle)
        await plugin.generateBundle.call(clientEnv, {}, clientBundle)
        const forwarded = forwardLikePluginRsc(serverBundle)

        expect(base.source).toEqual('base sheet')
        expect(file.source).toEqual('file sheet')
        expect(clientBase.source).toEqual('base sheet')
        expect(clientFile.source).toEqual('file sheet')
        expect(entry.viteMetadata?.importedCss).toEqual(
          new Set(['base.css', 'file.css', 'server-only.css']),
        )
        expect(forwarded.emitted).toEqual([
          'base.css.devup-forwarded',
          'file.css.devup-forwarded',
          'server-only.css',
        ])
        for (const name of forwarded.emitted) {
          clientBundle[name] = asset(name, name)
        }
        restore.generateBundle.handler({}, clientBundle)

        expect(base.fileName).toBe('base.css')
        expect(file.fileName).toBe('file.css')
        expect(clientBundle['base.css']).toBe(clientBase)
        expect(clientBundle['file.css']).toBe(clientFile)
        expect(Object.keys(clientBundle).sort()).toEqual([
          'base.css',
          'file.css',
          'server-only.css',
        ])
        expect(entry.viteMetadata?.importedCss).toEqual(
          new Set(['base.css', 'file.css', 'server-only.css']),
        )
      })

      it('ignores no-write analysis bundles when tracking server css', async () => {
        const [plugin, restore] = createPlugins({})
        const file = asset('file.css', 'devup-ui-3.css')
        const entry = chunk('entry.js', ['file.css'])
        const serverBundle: Bundle = {
          'file.css': file,
          'entry.js': entry,
        }
        await plugin.configResolved(rscConfig({}))
        await plugin.generateBundle.call(
          {
            environment: {
              name: 'rsc',
              config: { consumer: 'server', build: { write: false } },
            },
          },
          {},
          serverBundle,
        )
        const clientBundle: Bundle = {
          'file.css': asset('file.css', 'devup-ui-3.css'),
        }

        await plugin.generateBundle.call(clientEnv, {}, clientBundle)
        restore.generateBundle.handler({}, clientBundle)

        expect(entry.viteMetadata?.importedCss).toEqual(new Set(['file.css']))
        expect(file.fileName).toBe('file.css')
        expect(file.source).toBe('file sheet')
        expect(Object.keys(clientBundle)).toEqual(['file.css'])
      })

      it('keeps server forwarding for a different output file name', async () => {
        const [plugin, restore] = createPlugins({})
        const file = asset('devup-ui-3.server.css', 'devup-ui-3.css')
        const entry = chunk('entry.js', ['devup-ui-3.server.css'])
        const serverBundle: Bundle = {
          'devup-ui-3.server.css': file,
          'entry.js': entry,
        }
        const clientBundle: Bundle = {
          'devup-ui-3.client.css': asset(
            'devup-ui-3.client.css',
            'devup-ui-3.css',
          ),
        }
        await plugin.configResolved(rscConfig({ rsc: serverBundle }))
        await plugin.generateBundle.call(serverEnv, {}, serverBundle)

        await plugin.generateBundle.call(clientEnv, {}, clientBundle)
        const forwarded = forwardLikePluginRsc(serverBundle)
        for (const name of forwarded.emitted) clientBundle[name] = file
        restore.generateBundle.handler({}, clientBundle)

        expect(entry.viteMetadata?.importedCss).toEqual(
          new Set(['devup-ui-3.server.css']),
        )
        expect(forwarded.emitted).toEqual(['devup-ui-3.server.css'])
        expect(file.fileName).toBe('devup-ui-3.server.css')
        expect(file.source).toBe('file sheet')
        expect(Object.keys(clientBundle).sort()).toEqual([
          'devup-ui-3.client.css',
          'devup-ui-3.server.css',
        ])
      })
    })

    it('starts a build from its own options and ends it at closeBundle', async () => {
      const resetSpy = spyOn(wasm, 'resetBuildState').mockReturnValue(undefined)
      try {
        const first = createPlugin({})
        resetSpy.mockClear()
        createPlugin({})
        expect(resetSpy).not.toHaveBeenCalled()
        first.closeBundle()
        first.closeBundle()
        createPlugin({})
        expect(resetSpy).not.toHaveBeenCalled()
      } finally {
        resetSpy.mockRestore()
      }
    })

    it('resolves a stable id during build', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved({ command: 'build' })
      const importer = join('df', 'devup-ui', 'devup-ui.css')

      const first = plugin.resolveId('devup-ui.css', importer)
      const second = plugin.resolveId('devup-ui.css', importer)

      expect(first).toEqual(join(resolve('df', 'devup-ui'), 'devup-ui.css'))
      expect(first).toEqual(second)
      expect(first).not.toContain('?t=')
    })

    describe('serve sheet module identity', () => {
      const sheets = ['devup-ui.css', 'devup-ui-3.css'] as const
      const initialCss = '.a{color:red}'
      let nowSpy: ReturnType<typeof spyOn<typeof Date, 'now'>>

      beforeEach(() => {
        nowSpy = spyOn(Date, 'now').mockReturnValue(1_730_000_000_000)
      })

      afterEach(() => {
        nowSpy.mockRestore()
      })

      function resolveSheet(plugin: ViteTestPlugin, fileName: string) {
        const id = plugin.resolveId(fileName, join('df', 'devup-ui', fileName))
        if (typeof id !== 'string') throw new TypeError('Sheet did not resolve')
        return id
      }

      async function writeSheet(
        plugin: ViteTestPlugin,
        fileName: string,
        css: string,
      ) {
        getCssSpy.mockReturnValue(css)
        codeExtractSpy.mockReturnValue(
          createCodeExtractResult({
            css,
            cssFile: fileName,
            updatedBaseStyle: fileName === 'devup-ui.css',
          }),
        )
        await plugin.transform(
          `const sheet = ${JSON.stringify([fileName, css])}`,
          'sheet-owner.tsx',
        )
      }

      it.each(sheets)(
        'keeps %s identity when only the clock advances before any write',
        async (fileName) => {
          // Given
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'serve' })
          const first = resolveSheet(plugin, fileName)

          // When
          nowSpy.mockReturnValue(1_730_000_000_001)
          const second = resolveSheet(plugin, fileName)

          // Then
          expect(second).toBe(first)
        },
      )

      it.each(sheets)(
        'keeps %s identity when the same text is transformed again',
        async (fileName) => {
          // Given
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'serve' })
          await writeSheet(plugin, fileName, initialCss)
          const first = resolveSheet(plugin, fileName)
          writeFileSpy.mockClear()

          // When
          nowSpy.mockReturnValue(1_730_000_000_001)
          await writeSheet(plugin, fileName, initialCss)
          const second = resolveSheet(plugin, fileName)

          // Then
          expect(writeFileSpy).not.toHaveBeenCalled()
          expect(second).toBe(first)
        },
      )

      it.each(
        sheets.flatMap((fileName) =>
          [
            { change: 'longer', css: '.a{color:blue}' },
            { change: 'shorter', css: '.a{top:0}' },
            { change: 'same-length', css: '.a{color:sky}' },
          ].map((change) => ({ fileName, ...change })),
        ),
      )(
        'changes $fileName identity when $change text is written at the same clock time',
        async ({ fileName, css }) => {
          // Given: prime the load cache too, so length-based identity is exercised.
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'serve' })
          await writeSheet(plugin, fileName, initialCss)
          plugin.load(fileName)
          const first = resolveSheet(plugin, fileName)
          writeFileSpy.mockClear()

          // When
          await writeSheet(plugin, fileName, css)
          const second = resolveSheet(plugin, fileName)

          // Then
          expect(writeFileSpy.mock.calls).toEqual([
            [join(resolve('df', 'devup-ui'), fileName), css, 'utf-8'],
          ])
          expect(second).not.toBe(first)
        },
      )

      it.each(sheets)(
        'keeps other sheets independent when %s changes',
        async (changedSheet) => {
          // Given
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'serve' })
          for (const sheet of sheets)
            await writeSheet(plugin, sheet, initialCss)
          const otherSheet =
            changedSheet === 'devup-ui.css' ? 'devup-ui-3.css' : 'devup-ui.css'
          const otherId = resolveSheet(plugin, otherSheet)

          // When
          nowSpy.mockReturnValue(1_730_000_000_001)
          await writeSheet(plugin, changedSheet, '.a{color:sky}')

          // Then
          expect(resolveSheet(plugin, otherSheet)).toBe(otherId)
        },
      )

      it.each(sheets)(
        'keeps the build path for %s when text changes and time advances',
        async (fileName) => {
          // Given
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'build' })
          await writeSheet(plugin, fileName, initialCss)
          const first = resolveSheet(plugin, fileName)

          // When
          nowSpy.mockReturnValue(1_730_000_000_001)
          await writeSheet(plugin, fileName, '.a{color:sky}')

          // Then
          expect(first).toBe(join(resolve('df', 'devup-ui'), fileName))
          expect(resolveSheet(plugin, fileName)).toBe(first)
        },
      )
    })

    it('cache-busts the id during dev so a growing sheet invalidates', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved({ command: 'serve' })
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ cssFile: '', updatedBaseStyle: true }),
      )
      await plugin.transform('code', 'layout.tsx')
      const importer = join('df', 'devup-ui', 'devup-ui.css')
      const first = plugin.resolveId('devup-ui.css', importer)

      getCssSpy.mockReturnValue('css code with added styles')
      await plugin.transform('const addedStyles = true', 'layout.tsx')
      const second = plugin.resolveId('devup-ui.css', importer)

      expect(first).toMatch(/\?devup-revision=\d+$/)
      expect(second).toMatch(/\?devup-revision=\d+$/)
      expect(second).not.toBe(first)
    })

    describe('updates the page as it writes a sheet', () => {
      /**
       * Serve the plugin from a dev server whose module graph holds `modules`
       * for each sheet file. Each reload records the module and what the
       * disk held of the sheet when it ran.
       */
      function serve(
        plugin: ViteTestPlugin,
        modules: ReadonlyMap<string, readonly object[]>,
        environments: boolean,
      ) {
        const written = new Map<string, string>()
        writeFileSpy.mockImplementation(async (path: string, css: string) => {
          written.set(basename(path), css)
        })
        const reloads: [module: object, sheet: string | undefined][] = []
        const reloadModule = mock(async (module: object) => {
          const fileName = [...modules].find(([, list]) =>
            list.includes(module),
          )?.[0]
          reloads.push([module, written.get(fileName ?? '')])
        })
        const moduleGraph = {
          getModulesByFile: (file: string) => {
            const fileName = basename(file)
            expect(file).toBe(
              join(resolve('df', 'devup-ui'), fileName).replaceAll('\\', '/'),
            )
            const list = modules.get(fileName)
            return list && new Set(list)
          },
        }
        const configureServer: unknown = Reflect.get(plugin, 'configureServer')
        if (typeof configureServer !== 'function')
          throw new TypeError('configureServer is not a function')
        configureServer.call(plugin, {
          config: {},
          watcher: Object.assign(new EventEmitter(), { add() {} }),
          ...(environments
            ? {
                environments: {
                  client: {
                    name: 'client',
                    config: { consumer: 'client' },
                    moduleGraph,
                    reloadModule,
                  },
                },
              }
            : { moduleGraph, reloadModule }),
        })
        return reloads
      }

      async function extract(plugin: ViteTestPlugin, css: string) {
        getCssSpy.mockReturnValue(css)
        codeExtractSpy.mockReturnValueOnce(
          createCodeExtractResult({ css, cssFile: 'devup-ui-1.css' }),
        )
        await plugin.transform(`const css = ${JSON.stringify(css)}`, 'a.tsx')
      }

      it.each([true, false])(
        'updates every module of the sheet once the write lands (environments=%p)',
        async (environments) => {
          // Given: the page runs the module an earlier extraction imported
          // and the one the module graph holds now, which no module imports
          const imported = { importers: new Set([{ id: 'a.tsx' }]) }
          const pruned = { importers: new Set() }
          const plugin = createPlugin({})
          await plugin.configResolved({ command: 'serve' })
          const reloads = serve(
            plugin,
            new Map([['devup-ui-1.css', [imported, pruned]]]),
            environments,
          )

          // When
          await extract(plugin, '.a{color:red}')

          // Then
          expect(reloads).toEqual([
            [imported, '.a{color:red}'],
            [pruned, '.a{color:red}'],
          ])
        },
      )

      it('updates the sheet on each write of a burst, which the watcher drops', async () => {
        // Given
        const module = { importers: new Set() }
        const plugin = createPlugin({})
        await plugin.configResolved({ command: 'serve' })
        const reloads = serve(
          plugin,
          new Map([['devup-ui-1.css', [module]]]),
          true,
        )

        // When: two writes of one sheet within a few milliseconds
        await extract(plugin, '.a{color:red}')
        await extract(plugin, '.a{color:red}.b{color:blue}')

        // Then: the last update runs once the last sheet is on disk
        expect(reloads).toEqual([
          [module, '.a{color:red}'],
          [module, '.a{color:red}.b{color:blue}'],
        ])
      })

      it('updates no module of an unchanged sheet, or of one no page loaded', async () => {
        // Given
        const module = { importers: new Set() }
        const plugin = createPlugin({})
        await plugin.configResolved({ command: 'serve' })
        const reloads = serve(
          plugin,
          new Map([['devup-ui-2.css', [module]]]),
          true,
        )

        // When
        await extract(plugin, '.a{color:red}')
        await extract(plugin, '.a{color:red}')

        // Then
        expect(reloads).toEqual([])
      })
    })
  })

  it('should include default editor packages in vite config', () => {
    const plugin = createPlugin({})
    const config = callConfig(plugin)

    expect(config.optimizeDeps!.exclude).toEqual([
      '@devup-ui/components',
      '@devup-editor/react',
    ])
    expect(config.ssr!.noExternal).toEqual([/@devup-ui/, /@devup-editor/])
  })

  it.each(
    createTestMatrix({
      watch: [true, false],
      existsDevupFile: [true, false],
      existsDistDir: [true, false],
      existsSheetFile: [true, false],
      existsClassMapFile: [true, false],
      existsFileMapFile: [true, false],
      existsCssDir: [true, false],
      getDefaultTheme: ['theme', ''],
      singleCss: [true, false],
    }),
  )('should write data files', async (options) => {
    writeFileSpy.mockResolvedValueOnce(undefined)
    readFileSpy.mockResolvedValueOnce(JSON.stringify({}))
    getThemeInterfaceSpy.mockReturnValue('interface code')
    getDefaultThemeSpy.mockReturnValue(options.getDefaultTheme)
    existsSyncSpy.mockImplementation((path: string) => {
      if (path === 'devup.json') return options.existsDevupFile
      if (path === 'df') return options.existsDistDir
      if (path === resolve('df', 'devup-ui')) return options.existsCssDir
      if (path === join('df', 'sheet.json')) return options.existsSheetFile
      if (path === join('df', 'classMap.json'))
        return options.existsClassMapFile
      if (path === join('df', 'fileMap.json')) return options.existsFileMapFile
      return false
    })
    const readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue('{}')
    const plugin = createPlugin({ singleCss: options.singleCss })
    // Vite asks for the config of a plugin before it resolves its own
    const config = callConfig(plugin)
    readFileSyncSpy.mockRestore()
    expect(registerThemeSpy).toHaveBeenCalledTimes(1)
    await plugin.configResolved()
    if (options.existsDevupFile) {
      expect(readFileSpy).toHaveBeenCalledWith('devup.json', 'utf-8')
      expect(registerThemeSpy).toHaveBeenCalledWith({})
      expect(getThemeInterfaceSpy).toHaveBeenCalledWith(
        '@devup-ui/react',
        'CustomColors',
        'DevupThemeTypography',
        'CustomLength',
        'CustomShadows',
        'DevupTheme',
      )
      expect(writeFileSpy).toHaveBeenCalledWith(
        join('df', 'theme.d.ts'),
        'interface code',
        'utf-8',
      )
    } else {
      expect(registerThemeSpy).toHaveBeenCalledWith({})
    }

    if (options.getDefaultTheme) {
      expect(config.define).toEqual({
        'process.env.DEVUP_UI_DEFAULT_THEME': JSON.stringify(
          options.getDefaultTheme,
        ),
      })
    } else {
      expect(config.define).toEqual({})
    }
  })

  it('should fail the build when the theme cannot be loaded', async () => {
    existsSyncSpy.mockReturnValue(true)
    const error = new Error('unreadable devup.json')
    readFileSpy.mockImplementation(() => {
      throw error
    })
    const readFileSyncSpy = spyOn(fs, 'readFileSync').mockImplementation(() => {
      throw error
    })
    const plugin = createPlugin({})

    // Its define has no default theme, and the error is left to what follows
    expect(callConfig(plugin).define).toEqual({})
    readFileSyncSpy.mockRestore()
    await expect(plugin.configResolved({ command: 'build' })).rejects.toBe(
      error,
    )

    expect(registerThemeSpy).not.toHaveBeenCalledWith({})
    expect(console.error).not.toHaveBeenCalled()
  })

  it('should fail the build when the theme cannot be registered', async () => {
    existsSyncSpy.mockReturnValue(true)
    readFileSpy.mockResolvedValue(
      JSON.stringify({ theme: { colors: { default: { card: '#fff' } } } }),
    )
    const clash = new Error(
      "theme: color token 'card' and shadow token 'card' both become the CSS variable --card",
    )
    registerThemeSpy.mockImplementationOnce(() => {
      throw clash
    })
    const plugin = createPlugin({})

    await expect(plugin.configResolved({ command: 'build' })).rejects.toBe(
      clash,
    )
  })

  it.each([
    ['the dev server', { command: 'serve' }],
    ['vite build --watch', { command: 'build', build: { watch: {} } }],
  ])(
    'should report a theme error and keep %s running on an empty theme',
    async (_name, config) => {
      writeFileSpy.mockResolvedValueOnce(undefined)
      getThemeInterfaceSpy.mockReturnValue('interface code')
      existsSyncSpy.mockReturnValue(true)
      const error = new Error('error')
      readFileSpy.mockImplementation(() => {
        throw error
      })
      const plugin = createPlugin({})
      await plugin.configResolved(config)
      expect(console.error).toHaveBeenCalledWith(error)
      expect(registerThemeSpy).toHaveBeenCalledWith({})
      expect(writeFileSpy).toHaveBeenCalledWith(
        join('df', '.gitignore'),
        '*',
        'utf-8',
      )
    },
  )

  it.each([
    ['an Error', new Error('bad token'), 'bad token', true],
    ['an Error without a stack', new Error('bad token'), 'bad token', false],
    ['a thrown string', 'bad token', 'bad token', true],
  ])(
    'should show the overlay instead of reloading when a devup.json update throws %s',
    async (_name, thrown, message, keepStack) => {
      if (thrown instanceof Error && !keepStack) thrown.stack = undefined
      existsSyncSpy.mockReturnValue(true)
      readFileSpy.mockResolvedValue(
        JSON.stringify({ theme: { colors: { default: {} } } }),
      )
      registerThemeSpy.mockImplementation((theme: object) => {
        if (Object.keys(theme).length > 0) throw thrown
      })
      const send = mock()
      const environment = createHotUpdateEnvironment('client')
      const plugin = createPlugin({})

      await plugin.handleHotUpdate({
        file: 'devup.json',
        server: {
          moduleGraph: {
            invalidateModule: mock(),
            getModulesByFile: () => undefined,
          },
          ws: { send },
        },
        modules: [],
        timestamp: 1,
      })
      await plugin.hotUpdate.call(
        { environment },
        { file: 'devup.json', modules: [], timestamp: 2 },
      )

      const overlay = {
        type: 'error',
        err: {
          message,
          stack: keepStack ? expect.any(String) : '',
          plugin: 'devup-ui',
        },
      }
      expect(send).toHaveBeenCalledWith(overlay)
      expect(send).not.toHaveBeenCalledWith({ type: 'full-reload' })
      expect(environment.hot.send).toHaveBeenCalledWith(overlay)
      expect(console.error).toHaveBeenCalledWith(thrown)
    },
  )

  it('should watch change', async () => {
    writeFileSpy.mockResolvedValueOnce(undefined)
    getThemeInterfaceSpy.mockReturnValue('interface code')
    existsSyncSpy.mockReturnValue(true)
    readFileSpy.mockResolvedValueOnce(JSON.stringify({ theme: 'theme' }))
    const plugin = createPlugin({})
    await plugin.watchChange('devup.json')
    expect(writeFileSpy).toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      'interface code',
      'utf-8',
    )

    await plugin.watchChange('wrong')
  })

  it('forgets a deleted source and writes the sheets it changed', async () => {
    // Given: a transformed source whose bucket sheet was written
    const plugin = createPlugin({})
    await plugin.configResolved({ command: 'serve' })
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({ cssFile: 'devup-ui-1.css', css: 'old' }),
    )
    await plugin.transform('code', 'removed.tsx')
    using removeFileSpy = spyOn(wasm, 'removeFile')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    getCssSpy.mockImplementation((fileNum: number | null) =>
      fileNum === null ? 'base' : 'bucket',
    )
    // When: an edit is no removal, and a removal that changed nothing writes nothing
    const epoch = pluginUtils.engineEpoch(wasm)
    await plugin.watchChange('removed.tsx', { event: 'update' })
    expect(pluginUtils.engineEpoch(wasm)).toBe(epoch)
    await plugin.watchChange('removed.tsx', { event: 'delete' })
    // Then: a removal leaves the next reservation to reserve every file
    expect(pluginUtils.engineEpoch(wasm)).toBe(epoch + 1)
    expect(writeFileSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('devup-ui-1.css'),
      'bucket',
      'utf-8',
    )
    // When: the engine dropped styles of the deleted source
    await plugin.watchChange('removed.tsx?v=1', { event: 'delete' })
    // Then: the base and the bucket sheet are written again
    const cssDir = resolve('df', 'devup-ui')
    expect(removeFileSpy.mock.calls).toEqual([['removed.tsx'], ['removed.tsx']])
    expect(writeFileSpy).toHaveBeenCalledWith(
      join(cssDir, 'devup-ui-1.css'),
      'bucket',
      'utf-8',
    )
    expect(writeFileSpy).toHaveBeenCalledWith(
      join(cssDir, 'devup-ui.css'),
      'base',
      'utf-8',
    )
  })

  it('should invalidate and reload on devup hot update', async () => {
    writeFileSpy.mockResolvedValueOnce(undefined)
    getThemeInterfaceSpy.mockReturnValue('interface code')
    existsSyncSpy.mockReturnValue(true)
    readFileSpy.mockResolvedValueOnce(JSON.stringify({ theme: 'theme' }))
    const invalidateModule = mock()
    const send = mock()
    const module = {}
    const plugin = createPlugin({})

    const result = await plugin.handleHotUpdate({
      file: 'devup.json',
      server: {
        moduleGraph: { invalidateModule, getModulesByFile: () => undefined },
        ws: { send },
      },
      modules: [module],
      timestamp: 1,
    })

    expect(writeFileSpy).toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      'interface code',
      'utf-8',
    )
    expect(invalidateModule).toHaveBeenCalledWith(
      module,
      expect.any(Set),
      1,
      true,
    )
    expect(send).toHaveBeenCalledWith({ type: 'full-reload' })
    expect(result).toEqual([])
  })

  it('should skip hot update for unrelated files', async () => {
    existsSyncSpy.mockReturnValue(true)
    const invalidateModule = mock()
    const send = mock()
    const plugin = createPlugin({})

    const result = await plugin.handleHotUpdate({
      file: 'other.json',
      server: {
        moduleGraph: { invalidateModule, getModulesByFile: () => undefined },
        ws: { send },
      },
      modules: [],
      timestamp: 1,
    })

    expect(result).toBeUndefined()
    expect(writeFileSpy).not.toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      expect.any(String),
      'utf-8',
    )
    expect(invalidateModule).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  describe('Tailwind CSS definitions', () => {
    let directory: string
    let tailwindFile: string

    beforeEach(() => {
      directory = fs.mkdtempSync(join(os.tmpdir(), 'devup-vite-tailwind-'))
      tailwindFile = join(directory, 'tailwind.css')
      fs.writeFileSync(tailwindFile, '@theme { --color-brand: #0af; }')
      existsSyncSpy.mockReturnValue(true)
      readFileSpy.mockResolvedValue(
        JSON.stringify({ tailwind: { css: tailwindFile } }),
      )
    })

    afterEach(() => {
      fs.rmSync(directory, { recursive: true, force: true })
    })

    it('registers the text of the Tailwind CSS with the theme', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved()
      expect(registerThemeSpy).toHaveBeenCalledWith({
        tailwindCss: '@theme { --color-brand: #0af; }',
      })
    })

    it('reads it again when the Tailwind CSS changes', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved()
      registerThemeSpy.mockClear()
      fs.writeFileSync(tailwindFile, '@theme { --color-brand: #f00; }')

      await plugin.watchChange(tailwindFile)

      expect(registerThemeSpy).toHaveBeenCalledWith({
        tailwindCss: '@theme { --color-brand: #f00; }',
      })
    })

    it('compiles every module again when the Tailwind CSS changes', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved()
      const first = {}
      const second = {}
      const environment = {
        ...createHotUpdateEnvironment('client'),
        moduleGraph: {
          invalidateModule: mock(),
          getModulesByFile: () => undefined,
          idToModuleMap: new Map([
            ['a', first],
            ['b', second],
          ]),
        },
      }

      const result = await plugin.hotUpdate.call(
        { environment },
        { file: tailwindFile, modules: [{}], timestamp: 1 },
      )

      expect(environment.moduleGraph.invalidateModule).toHaveBeenCalledTimes(2)
      expect(environment.moduleGraph.invalidateModule).toHaveBeenCalledWith(
        first,
        expect.any(Set),
        1,
        true,
      )
      expect(environment.hot.send).toHaveBeenCalledWith({ type: 'full-reload' })
      expect(result).toEqual([])
    })

    it('compiles every module again on a Vite 5 hot update', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved()
      const invalidateModule = mock()
      const send = mock()
      const module = {}

      const result = await plugin.handleHotUpdate({
        file: tailwindFile,
        server: {
          moduleGraph: {
            invalidateModule,
            getModulesByFile: () => undefined,
            idToModuleMap: new Map([['a', module]]),
          },
          ws: { send },
        },
        modules: [],
        timestamp: 2,
      })

      expect(invalidateModule).toHaveBeenCalledWith(
        module,
        expect.any(Set),
        2,
        true,
      )
      expect(send).toHaveBeenCalledWith({ type: 'full-reload' })
      expect(result).toEqual([])
    })

    it('leaves a Tailwind CSS that is gone alone', async () => {
      const plugin = createPlugin({})
      await plugin.configResolved()
      registerThemeSpy.mockClear()
      existsSyncSpy.mockReturnValue(false)

      await plugin.watchChange(tailwindFile)

      expect(registerThemeSpy).not.toHaveBeenCalled()
    })
  })
  function createHotUpdateEnvironment(consumer: 'client' | 'server') {
    return {
      config: { consumer },
      moduleGraph: {
        invalidateModule: mock(),
        getModulesByFile: () => undefined,
      },
      hot: { send: mock() },
    }
  }

  it('should invalidate and reload the client on a devup.json change', async () => {
    writeFileSpy.mockResolvedValueOnce(undefined)
    getThemeInterfaceSpy.mockReturnValue('interface code')
    existsSyncSpy.mockReturnValue(true)
    readFileSpy.mockResolvedValueOnce(JSON.stringify({ theme: 'theme' }))
    const environment = createHotUpdateEnvironment('client')
    const module = {}
    const plugin = createPlugin({})

    const result = await plugin.hotUpdate.call(
      { environment },
      { file: 'devup.json', modules: [module], timestamp: 1 },
    )

    expect(writeFileSpy).toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      'interface code',
      'utf-8',
    )
    expect(environment.moduleGraph.invalidateModule).toHaveBeenCalledWith(
      module,
      expect.any(Set),
      1,
      true,
    )
    expect(environment.hot.send).toHaveBeenCalledWith({ type: 'full-reload' })
    expect(result).toEqual([])
  })

  // The plugin updates the page's sheets as it writes them: the watcher drops
  // a write within 50 ms of another to the same file.
  it.each(['devup-ui.css', 'devup-ui-3.css'])(
    'should keep the watcher updates of %s out of the client',
    async (fileName) => {
      const environment = createHotUpdateEnvironment('client')
      const plugin = createPlugin({})
      const file = join(resolve('df', 'devup-ui'), fileName)

      const result = await plugin.hotUpdate.call(
        { environment },
        { file, modules: [{}], timestamp: 1 },
      )
      const send = mock()
      const legacy = await plugin.handleHotUpdate({
        file,
        server: { moduleGraph: environment.moduleGraph, ws: { send } },
        modules: [{}],
        timestamp: 1,
      })

      expect(result).toEqual([])
      expect(legacy).toEqual([])
      expect(environment.hot.send).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['an unrelated file', 'other.json'],
    [
      'an app sheet named like a devup sheet',
      resolve('public', 'devup-ui.css'),
    ],
  ])('should leave client hot updates of %s to vite', async (_name, file) => {
    existsSyncSpy.mockReturnValue(true)
    const environment = createHotUpdateEnvironment('client')
    const plugin = createPlugin({})

    const result = await plugin.hotUpdate.call(
      { environment },
      { file, modules: [{}], timestamp: 1 },
    )

    expect(result).toBeUndefined()
    expect(writeFileSpy).not.toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      expect.any(String),
      'utf-8',
    )
    expect(environment.moduleGraph.invalidateModule).not.toHaveBeenCalled()
    expect(environment.hot.send).not.toHaveBeenCalled()
  })

  // A module runner cannot apply CSS: Vite would restart the render with a
  // full reload, and the modules transformed again would write again.
  it.each(['devup-ui.css', 'devup-ui-3.css'])(
    'should keep %s updates out of server environments',
    async (fileName) => {
      const environment = createHotUpdateEnvironment('server')
      const plugin = createPlugin({})

      const result = await plugin.hotUpdate.call(
        { environment },
        {
          file: join(resolve('df', 'devup-ui'), fileName),
          modules: [{}],
          timestamp: 1,
        },
      )

      expect(result).toEqual([])
      expect(environment.hot.send).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['a source module', join(resolve('src'), 'App.tsx')],
    [
      'an app sheet named like a devup sheet',
      resolve('public', 'devup-ui.css'),
    ],
    ['devup.json', 'devup.json'],
  ])('should leave server hot updates of %s to vite', async (_name, file) => {
    existsSyncSpy.mockReturnValue(true)
    const environment = createHotUpdateEnvironment('server')
    const plugin = createPlugin({})

    const result = await plugin.hotUpdate.call(
      { environment },
      { file, modules: [{}], timestamp: 1 },
    )

    expect(result).toBeUndefined()
    expect(environment.hot.send).not.toHaveBeenCalled()
  })

  it('should print error when watch change error', async () => {
    writeFileSpy.mockResolvedValueOnce(undefined)
    getThemeInterfaceSpy.mockReturnValue('interface code')
    existsSyncSpy.mockImplementation(
      (path: fs.PathLike) => path === 'devup.json',
    )
    mkdirSpy.mockImplementation(() => {
      throw new Error('error')
    })
    const plugin = createPlugin({})
    await plugin.watchChange('devup.json')
    expect(console.error).toHaveBeenCalledWith(expect.any(Error))
  })

  it('should load', () => {
    getCssSpy.mockReturnValue('css code')
    const plugin = createPlugin({})
    expect(plugin.load('devup-ui.css')).toEqual(expect.any(String))
    expect(plugin.load('devup-ui-10.css')).toEqual(expect.any(String))
  })

  it.each(
    createTestMatrix({
      extractCss: [true, false],
      updatedBaseStyle: [true, false],
    }),
  )('should transform', async (options) => {
    getCssSpy.mockReturnValue('css code')
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        css: 'css code',
        code: 'code',
        cssFile: 'devup-ui.css',
        map: undefined,
        updatedBaseStyle: options.updatedBaseStyle,
      }),
    )

    const plugin = createPlugin(options)

    expect(await plugin.transform('code', 'devup-ui.wrong')).toEqual(undefined)
    expect(await plugin.transform('code', 'devup-ui.tsx')).toEqual(
      options.extractCss ? { code: 'code' } : undefined,
    )

    if (options.extractCss) {
      expect(
        await plugin.transform('code', 'node_modules/test/index.tsx'),
      ).toEqual(undefined)
      expect(
        await plugin.transform(
          'code',
          'node_modules/@devup-ui/hello/index.tsx',
        ),
      ).toEqual({ code: 'code' })
      expect(
        await plugin.transform(
          'code',
          'node_modules/@devup-editor/react/index.tsx',
        ),
      ).toEqual({ code: 'code' })

      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({
          css: 'css code test next',
          code: 'code',
          cssFile: 'devup-ui.css',
          map: undefined,
          updatedBaseStyle: options.updatedBaseStyle,
        }),
      )
      expect(writeFileSpy).toHaveBeenCalledWith(
        join(resolve('df', 'devup-ui'), 'devup-ui.css'),
        'css code',
        'utf-8',
      )
      expect(
        await plugin.transform(
          'code',
          'node_modules/@devup-ui/hello/index.tsx',
        ),
      ).toEqual({ code: 'code' })
    }
    expect(await plugin.load('devup-ui.css')).toEqual(expect.any(String))

    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        css: 'long css code',
        code: 'long code',
        cssFile: 'devup-ui.css',
        map: undefined,
        updatedBaseStyle: options.updatedBaseStyle,
      }),
    )
    expect(await plugin.transform('code', 'devup-ui.tsx')).toEqual(
      options.extractCss ? { code: 'long code' } : undefined,
    )
  })

  it('extracts MDX in a post transform, after the MDX plugin compiled it', async () => {
    // Given
    codeExtractSpy.mockReturnValue(createCodeExtractResult({ code: 'mdx' }))
    const [plugin, , mdxPlugin] = DevupUI({
      engine: 'wasm',
    }) as unknown as [
      ViteTestPlugin,
      ViteTestRestorePlugin,
      Pick<ViteTestPlugin, 'name' | 'transform'> & { enforce: 'post' },
    ]
    activePlugins.push(withHookHandlers(plugin))
    expect(mdxPlugin).toEqual({
      name: 'devup-ui:mdx',
      sharedDuringBuild: true,
      enforce: 'post',
      transform: {
        filter: { id: /\.mdx(?:\?.*)?$/i },
        handler: expect.any(Function),
      },
    })
    withHookHandlers(mdxPlugin)
    // When / Then: only the post transform takes MDX, and it takes only MDX
    expect(await plugin.transform('compiled', 'docs/page.mdx')).toBeUndefined()
    expect(
      await mdxPlugin.transform('compiled', 'docs/page.tsx'),
    ).toBeUndefined()
    expect(
      await mdxPlugin.transform('compiled', 'docs/page.mdx?import'),
    ).toEqual({ code: 'mdx' })
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)
    expect(codeExtractSpy.mock.calls[0]?.slice(0, 2)).toEqual([
      'docs/page.mdx',
      'compiled',
    ])
  })

  it.each(
    createTestMatrix({
      extractCss: [true, false],
    }),
  )('should generateBundle', async (options) => {
    getCssSpy.mockReturnValue('css code test')
    const plugin = createPlugin({
      extractCss: options.extractCss,
      singleCss: true,
    })
    const bundle: Record<string, { source: string; name: string }> = {
      'devup-ui.css': { source: 'css code', name: 'devup-ui.css' },
    }
    plugin.load('devup-ui.css')
    await plugin.generateBundle({}, bundle)
    if (options.extractCss) {
      expect(bundle['devup-ui.css'].source).toEqual('css code test')
    } else {
      expect(bundle['devup-ui.css'].source).toEqual('css code')
    }
  })

  it('should resolveId', () => {
    getCssSpy.mockReturnValue('css code')
    {
      const plugin = createPlugin({})
      expect(
        plugin.resolveId('devup-ui.css', 'df/devup-ui/devup-ui.css'),
      ).toEqual(expect.any(String))

      expect(plugin.resolveId('other.css', 'df/devup-ui/devup-ui.css')).toEqual(
        undefined,
      )
    }

    {
      const plugin = createPlugin({
        cssDir: '',
      })
      expect(plugin.resolveId('devup-ui.css')).toEqual(expect.any(String))
    }
  })

  it('should resolve id with cssMap', () => {
    getCssSpy.mockReturnValue('css code')
    const plugin = createPlugin({})
    expect(plugin.load('devup-ui.css')).toEqual(expect.any(String))
    expect(plugin.load('other.css')).toEqual(undefined)

    expect(
      plugin.resolveId('devup-ui.css', 'df/devup-ui/devup-ui.css'),
    ).toEqual(expect.any(String))
  })

  it('overwrites the interface code with nothing when the theme has no tokens', async () => {
    readFileSpy.mockResolvedValueOnce(JSON.stringify({}))
    getThemeInterfaceSpy.mockReturnValue('')
    existsSyncSpy.mockReturnValue(true)
    const plugin = createPlugin({})
    await plugin.configResolved()
    expect(writeFileSpy).toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      '',
      'utf-8',
    )
  })

  it('extracts a file that reaches Devup UI only through a project module', async () => {
    const source = `import { Box } from './ui'
export const a = <Box bg="red" />`
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: '',
        cssFile: undefined,
        map: undefined,
        updatedBaseStyle: false,
      }),
    )
    const plugin = createPlugin({})

    expect(await plugin.transform(source, 'src/App.tsx')).toEqual({
      code: '<div className="a" />',
    })
    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
  })

  it('extracts a file that only the Emotion css prop compiles (pragma, no Devup UI import)', async () => {
    const source = `/** @jsxImportSource @emotion/react */
export const a = <div css={{ color: 'red' }} />`
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: '',
        cssFile: undefined,
        map: undefined,
        updatedBaseStyle: false,
      }),
    )
    const plugin = createPlugin({})

    expect(await plugin.transform(source, 'src/App.tsx')).toEqual({
      code: '<div className="a" />',
    })
    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
  })

  it('sholud add relative path to css file', async () => {
    getCssSpy.mockReturnValue('css code')
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        css: 'css code',
        code: 'code',
        cssFile: 'devup-ui.css',
        map: undefined,
        updatedBaseStyle: false,
      }),
    )
    const plugin = createPlugin({})
    relativeSpy.mockReturnValue('./df/devup-ui/devup-ui.css')
    await plugin.transform('code', 'foo.tsx')

    expect(codeExtractSpy).toHaveBeenCalledWith(
      'foo.tsx',
      'code',
      '@devup-ui/react',
      './df/devup-ui/devup-ui.css',
      false,
      true,
      false,
      {
        '@emotion/react': null,
        '@emotion/styled': 'styled',
        '@emotion/css': null,
        '@vanilla-extract/css': null,
        '@vanilla-extract/css-utils': null,
        'styled-components': 'styled',
      },
    )

    relativeSpy.mockReturnValue('df/devup-ui/devup-ui.css')
    await plugin.transform('code', 'foo.tsx')
    expect(codeExtractSpy).toHaveBeenCalledWith(
      'foo.tsx',
      'code',
      '@devup-ui/react',
      './df/devup-ui/devup-ui.css',
      false,
      true,
      false,
      {
        '@emotion/react': null,
        '@emotion/styled': 'styled',
        '@emotion/css': null,
        '@vanilla-extract/css': null,
        '@vanilla-extract/css-utils': null,
        'styled-components': 'styled',
      },
    )
  })

  it('should not create css file when cssFile is empty', async () => {
    getCssSpy.mockReturnValue('css code')
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        css: 'css code',
        code: 'code',
        cssFile: '',
        map: undefined,
        updatedBaseStyle: false,
      }),
    )
    const plugin = createPlugin({})
    await plugin.transform('code', 'foo.tsx')
    expect(writeFileSpy).not.toHaveBeenCalled()
  })

  // Every write wakes the dev server's watcher, so a transform that leaves a
  // sheet unchanged must not touch it: the reload the write causes would
  // transform the module again, which would write again.
  it('writes a sheet only when its css changes', async () => {
    const plugin = createPlugin({})
    const sheet = join(resolve('df', 'devup-ui'), 'devup-ui-3.css')
    const transformWith = (css: string | undefined) => {
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ css, cssFile: 'devup-ui-3.css' }),
      )
      return plugin.transform('code', 'foo.tsx')
    }

    await transformWith('.a{color:red}')
    await transformWith('.a{color:red}')
    // `css` is unset when the transform added no styles
    await transformWith(undefined)
    expect(writeFileSpy.mock.calls).toEqual([[sheet, '.a{color:red}', 'utf-8']])

    await transformWith('.a{color:red}.b{color:blue}')
    expect(writeFileSpy.mock.calls).toEqual([
      [sheet, '.a{color:red}', 'utf-8'],
      [sheet, '.a{color:red}.b{color:blue}', 'utf-8'],
    ])
  })

  it('writes the base sheet only when it changes', async () => {
    const plugin = createPlugin({})
    const baseSheet = join(resolve('df', 'devup-ui'), 'devup-ui.css')
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({ cssFile: '', updatedBaseStyle: true }),
    )

    getCssSpy.mockReturnValue('*{margin:0}')
    await plugin.transform('code', 'layout.tsx')
    await plugin.transform('code', 'layout.tsx')
    getCssSpy.mockReturnValue('*{margin:0}body{font-family:Pretendard}')
    await plugin.transform('code', 'layout.tsx')

    expect(writeFileSpy.mock.calls).toEqual([
      [baseSheet, '*{margin:0}', 'utf-8'],
      [baseSheet, '*{margin:0}body{font-family:Pretendard}', 'utf-8'],
    ])
  })

  it('should not generate bundle when css file is not found', async () => {
    const plugin = createPlugin({})
    const bundle = {}
    await plugin.generateBundle({}, bundle)
    expect(bundle).toEqual({})
  })

  it('should call setPrefix when prefix option is configured', async () => {
    const plugin = createPlugin({ prefix: 'my-prefix' })
    await plugin.configResolved()
    expect(setPrefixSpy).toHaveBeenCalledWith('my-prefix')
  })

  it.each([
    [undefined, true],
    [true, true],
    [false, false],
  ] as const)(
    'sets the license banner from licenseBanner=%s',
    async (licenseBanner, expected) => {
      using setLicenseBanner = spyOn(wasm, 'setLicenseBanner').mockReturnValue(
        undefined,
      )
      await createPlugin({ licenseBanner }).configResolved()
      expect(setLicenseBanner).toHaveBeenCalledWith(expected)
    },
  )
})

describe('module resolver', () => {
  it('resolves imports to Vite ids and watches the modules read', async () => {
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ dependencies: ['/p/src/tokens.ts'] }),
      )
      const plugin = createPlugin({})
      await plugin.configResolved({ root: '/p' })
      const resolveModule = setModuleResolverSpy.mock.calls[0][0] as (
        specifier: string,
        importer: string,
      ) => { path: string } | undefined
      expect(resolveModule('./plugin.test', import.meta.path)?.path).toBe(
        import.meta.path.replaceAll('\\', '/'),
      )
      const addWatchFile = mock()
      await plugin.transform.call(
        { addWatchFile } as never,
        'code',
        '/p/src/App.tsx',
      )
      expect(addWatchFile).toHaveBeenCalledWith('/p/src/tokens.ts')
    } finally {
      setModuleResolverSpy.mockRestore()
    }
  })

  it('resolves packages with the conditions Vite resolves them with', async () => {
    const root = fs.mkdtempSync(join(os.tmpdir(), 'devup-vite-conditions-'))
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      await Bun.write(
        join(root, 'node_modules/split/package.json'),
        JSON.stringify({
          exports: {
            node: './node.js',
            browser: './browser.js',
            production: './production.js',
          },
        }),
      )
      await Bun.write(join(root, 'node_modules/split/browser.js'), 'browser')
      await Bun.write(
        join(root, 'node_modules/split/production.js'),
        'production',
      )
      const resolved = async (config: object) => {
        await createPlugin({}).configResolved({ root, ...config })
        const resolveModule = setModuleResolverSpy.mock.calls.at(-1)?.[0] as (
          specifier: string,
          importer: string,
        ) => { code: string } | undefined
        return resolveModule('split', join(root, 'src/App.tsx'))?.code
      }
      expect(
        await resolved({
          resolve: { conditions: ['module', 'browser'] },
        }),
      ).toBe('browser')
      expect(
        await resolved({
          isProduction: true,
          resolve: { conditions: ['development|production'] },
        }),
      ).toBe('production')
    } finally {
      setModuleResolverSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('build transforms shared across environments', () => {
  function environmentContext(name: string) {
    return {
      environment: { name, config: { consumer: 'server' as const } },
      addWatchFile: mock(),
    }
  }

  function transformIn(
    plugin: ViteTestPlugin,
    name: string,
    code = 'source',
    id = '/app/src/page.tsx',
  ) {
    const context = environmentContext(name)
    return {
      context,
      result: plugin.transform.call(context, code, id),
    }
  }

  async function buildPlugin(build?: { watch?: object | null }) {
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build', build })
    codeExtractSpy.mockImplementation(() =>
      createCodeExtractResult({ dependencies: ['/app/src/tone.ts'] }),
    )
    return plugin
  }

  it('extracts a module once and reports its dependencies in every environment', async () => {
    // Given
    const plugin = await buildPlugin()
    // When
    const rsc = transformIn(plugin, 'rsc')
    const first = await rsc.result
    const ssr = transformIn(plugin, 'ssr')
    const second = await ssr.result
    // Then
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)
    expect(rsc.context.addWatchFile.mock.calls).toEqual([['/app/src/tone.ts']])
    expect(ssr.context.addWatchFile.mock.calls).toEqual([['/app/src/tone.ts']])
  })

  it('extracts again once the code changes', async () => {
    const plugin = await buildPlugin()
    await transformIn(plugin, 'rsc', 'a').result
    await transformIn(plugin, 'ssr', 'b').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })

  it('extracts again once the config is read again', async () => {
    const plugin = await buildPlugin()
    await transformIn(plugin, 'rsc').result
    await plugin.watchChange('devup.json')
    await transformIn(plugin, 'ssr').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })

  it('extracts again once the class-slot reservation changes', async () => {
    const plugin = await buildPlugin()
    await transformIn(plugin, 'rsc').result
    await plugin.watchChange('/app/src/other.tsx')
    await transformIn(plugin, 'ssr').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })

  it('forgets every transform as a new build starts', async () => {
    const plugin = await buildPlugin()
    await transformIn(plugin, 'rsc').result
    await plugin.configResolved({ command: 'build' })
    await transformIn(plugin, 'rsc').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })

  it('keeps no transform when writing its sheet fails', async () => {
    const plugin = await buildPlugin()
    writeFileSpy.mockRejectedValueOnce(new Error('disk full'))
    await expect(transformIn(plugin, 'rsc').result).rejects.toThrow('disk full')
    await transformIn(plugin, 'ssr').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })

  it('extracts every transform in a watch build', async () => {
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build', build: { watch: {} } })
    await transformIn(plugin, 'client').result
    await transformIn(plugin, 'ssr').result
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
  })
})

describe('build source cache', () => {
  /** The cache `readSource` reads through now, as plugin-utils keeps it */
  const activeSourceCache = () =>
    (globalThis as { __devupSourceCache?: pluginUtils.SourceCache })
      .__devupSourceCache
  /** The source cache active while each extraction and numbering ran */
  function observeCaches() {
    const caches: (pluginUtils.SourceCache | undefined)[] = []
    codeExtractSpy.mockImplementation(() => {
      caches.push(activeSourceCache())
      return createCodeExtractResult()
    })
    const collect = spyOn(pluginUtils, 'collectNumberedFiles')
    collect.mockImplementation(() => {
      caches.push(activeSourceCache())
      return []
    })
    return { caches, [Symbol.dispose]: () => collect.mockRestore() }
  }

  it('numbers and extracts a one-shot build through one cache', async () => {
    using observed = observeCaches()
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build' })
    await plugin.transform('a', '/app/src/a.tsx')
    await plugin.transform('b', '/app/src/b.tsx')
    const [cache] = observed.caches
    expect(cache).toBeInstanceOf(Map)
    expect(observed.caches).toEqual([cache, cache, cache])
    expect(activeSourceCache()).toBeUndefined()
  })

  it('starts a new cache with every build', async () => {
    using observed = observeCaches()
    const plugin = createPlugin()
    await plugin.configResolved({ command: 'build' })
    await plugin.configResolved({ command: 'build' })
    const [first, second] = observed.caches
    expect(first).toBeInstanceOf(Map)
    expect(second).toBeInstanceOf(Map)
    expect(second).not.toBe(first)
  })

  it.each([
    { command: 'serve' as const },
    { command: 'build' as const, build: { watch: {} } },
  ])('reads from disk on every pass of $command', async (config) => {
    using observed = observeCaches()
    const plugin = createPlugin()
    await plugin.configResolved(config)
    await plugin.transform('a', '/app/src/a.tsx')
    expect(observed.caches).toEqual([undefined, undefined])
  })
})

describe('hook filters', () => {
  type FilteredHook = {
    filter: { id: RegExp | { include: RegExp; exclude: RegExp } }
    handler: unknown
  }
  function filters() {
    const [plugin, , mdxPlugin] = DevupUI({ engine: 'wasm' }) as unknown as [
      Record<'transform' | 'load' | 'resolveId', FilteredHook> & ViteTestPlugin,
      unknown,
      { transform: FilteredHook },
    ]
    activePlugins.push(plugin)
    const transform = plugin.transform.filter.id as {
      include: RegExp
      exclude: RegExp
    }
    return {
      transform,
      mdx: mdxPlugin.transform.filter.id as RegExp,
      load: plugin.load.filter.id as RegExp,
      resolveId: plugin.resolveId.filter.id as RegExp,
    }
  }

  it('passes only source modules outside foreign packages to the transform', () => {
    const { transform } = filters()
    const passes = (id: string) =>
      transform.include.test(id) && !transform.exclude.test(id)
    expect(passes('/app/src/page.tsx')).toBe(true)
    expect(passes('/app/src/page.TSX?v=1')).toBe(true)
    expect(passes('/app/src/util.mts')).toBe(true)
    expect(passes('/app/node_modules/@devup-ui/react/index.js')).toBe(true)
    expect(passes('/app/src/page.css')).toBe(false)
    expect(passes('/app/src/page.mdx')).toBe(false)
    expect(passes('/app/node_modules/react/index.js')).toBe(false)
  })

  it('passes only MDX to the post transform', () => {
    const { mdx } = filters()
    expect(mdx.test('/app/docs/page.mdx')).toBe(true)
    expect(mdx.test('/app/docs/page.MDX?import')).toBe(true)
    expect(mdx.test('/app/docs/page.tsx')).toBe(false)
  })

  it('passes only devup sheets to resolveId and load', () => {
    const { load, resolveId } = filters()
    for (const filter of [load, resolveId]) {
      expect(filter.test('/app/df/devup-ui.css')).toBe(true)
      expect(filter.test('../df/devup-ui-12.css?devup-revision=3')).toBe(true)
      expect(filter.test('/app/src/page.tsx')).toBe(false)
      expect(filter.test('/app/src/devup-ui.css.ts')).toBe(false)
    }
  })
})
