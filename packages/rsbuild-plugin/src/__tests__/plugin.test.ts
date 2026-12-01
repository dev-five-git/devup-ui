import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as fsPromises from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import * as pluginUtils from '@devup-ui/plugin-utils'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'

import { DevupUI as createPlugin } from '../plugin'

const realExistsSync = fs.existsSync
const wasm = pluginUtils.loadCompiler('wasm')
const DevupUI = (options: Parameters<typeof createPlugin>[0] = {}) =>
  createPlugin({ ...options, engine: 'wasm' })

describe('shorthand creation boundary', () => {
  it.each([undefined, 'native'] as const)(
    'registers real native shorthands when engine=%s',
    (engine) => {
      // Given
      const native = pluginUtils.loadCompiler('native')
      native.resetStateForTesting()
      // When
      createPlugin({ engine, shorthands: { insetX: ['left', 'right'] } })
      const output = native.codeExtract(
        'engine.tsx',
        'import { Box } from "@devup-ui/react"; export const box = <Box insetX="19px" />',
        '@devup-ui/react',
        './df',
        true,
        false,
        true,
        {},
      )
      try {
        // Then
        expect(output.css).toContain('left:19px')
        expect(output.css).toContain('right:19px')
      } finally {
        output.free()
        native.resetStateForTesting()
      }
    },
  )

  it('rejects malformed shorthand before consulting the selector', () => {
    // Given
    const selection = spyOn(pluginUtils, 'loadCompiler')
    try {
      // When / Then
      expect(() =>
        Reflect.apply(createPlugin, undefined, [
          { engine: 'invalid', shorthands: { bgx: ['backgroundColour'] } },
        ]),
      ).toThrow(pluginUtils.ShorthandConfigError)
      expect(selection).not.toHaveBeenCalled()
    } finally {
      selection.mockRestore()
    }
  })

  it('registers canonical targets when the plugin is created', () => {
    const registration = spyOn(wasm, 'registerShorthands').mockReturnValue(
      undefined,
    )
    try {
      DevupUI({ shorthands: { bgx: ['backgroundColor', 'py', '--Gap'] } })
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
    const registration = spyOn(wasm, 'registerShorthands').mockReturnValue(
      undefined,
    )
    try {
      expect(() =>
        Reflect.apply(DevupUI, undefined, [
          { shorthands: { bgx: ['backgroundColour'] } },
        ]),
      ).toThrow(pluginUtils.ShorthandConfigError)
      expect(registration).not.toHaveBeenCalled()
    } finally {
      registration.mockRestore()
    }
  })

  it('reads StyleX under the styleResolution it is given, the default otherwise', () => {
    using resolution = spyOn(wasm, 'setStylexStyleResolution')
    DevupUI({ stylex: { styleResolution: 'legacy-expand-shorthands' } })
    DevupUI()
    expect(resolution.mock.calls).toEqual([
      ['legacy-expand-shorthands'],
      ['property-specificity'],
    ])
  })

  it('rejects an unknown styleResolution before selecting a compiler', () => {
    using selection = spyOn(pluginUtils, 'loadCompiler')
    expect(() =>
      Reflect.apply(DevupUI, undefined, [{ stylex: { styleResolution: 1 } }]),
    ).toThrow(pluginUtils.StylexConfigError)
    expect(selection).not.toHaveBeenCalled()
  })
})

type CodeExtractResult = pluginUtils.DevupCompilerOutput
type RsbuildPlugin = ReturnType<typeof DevupUI>
type RsbuildSetupContext = Parameters<RsbuildPlugin['setup']>[0]

function createCodeExtractResult(
  overrides: Partial<CodeExtractResult> = {},
): CodeExtractResult {
  return {
    code: '<div></div>',
    css: '',
    cssFile: 'devup-ui.css',
    map: undefined,
    dependencies: [],
    updatedBaseStyle: false,
    free: mock(),
    [Symbol.dispose]: mock(),
    ...overrides,
  }
}

function createSetupContext(
  overrides: Partial<RsbuildSetupContext> = {},
): RsbuildSetupContext {
  return {
    transform: mock(),
    modifyRsbuildConfig: mock(),
    modifyRspackConfig: mock(),
    onBeforeBuild: mock(),
    context: { rootPath: process.cwd() },
    renderChunk: mock(),
    generateBundle: mock(),
    closeBundle: mock(),
    resolve: mock(),
    load: mock(),
    watchChange: mock(),
    resolveId: mock(),
    ...overrides,
  } as unknown as RsbuildSetupContext
}

let existsSyncSpy: ReturnType<typeof spyOn>
let writeFileSyncSpy: ReturnType<typeof spyOn>
let mkdirSpy: ReturnType<typeof spyOn>
let readFileSpy: ReturnType<typeof spyOn>
let writeFileSpy: ReturnType<typeof spyOn>
let codeExtractSpy: ReturnType<typeof spyOn>
let getDefaultThemeSpy: ReturnType<typeof spyOn>
let getThemeInterfaceSpy: ReturnType<typeof spyOn>
let registerThemeSpy: ReturnType<typeof spyOn>
let setDebugSpy: ReturnType<typeof spyOn>
let setPrefixSpy: ReturnType<typeof spyOn>

beforeAll(() => {
  existsSyncSpy = spyOn(fs, 'existsSync').mockReturnValue(false)
  writeFileSyncSpy = spyOn(fs, 'writeFileSync').mockReturnValue(undefined)
  mkdirSpy = spyOn(fsPromises, 'mkdir').mockResolvedValue(undefined)
  readFileSpy = spyOn(fsPromises, 'readFile').mockResolvedValue('{}')
  writeFileSpy = spyOn(fsPromises, 'writeFile').mockResolvedValue(undefined)
  codeExtractSpy = spyOn(wasm, 'codeExtract')
  getDefaultThemeSpy = spyOn(wasm, 'getDefaultTheme').mockReturnValue('')
  getThemeInterfaceSpy = spyOn(wasm, 'getThemeInterface').mockReturnValue('')
  registerThemeSpy = spyOn(wasm, 'registerTheme').mockReturnValue(undefined)
  setDebugSpy = spyOn(wasm, 'setDebug').mockReturnValue(undefined)
  setPrefixSpy = spyOn(wasm, 'setPrefix').mockReturnValue(undefined)
})

afterAll(() => {
  existsSyncSpy.mockRestore()
  writeFileSyncSpy.mockRestore()
  mkdirSpy.mockRestore()
  readFileSpy.mockRestore()
  writeFileSpy.mockRestore()
  codeExtractSpy.mockRestore()
  getDefaultThemeSpy.mockRestore()
  getThemeInterfaceSpy.mockRestore()
  registerThemeSpy.mockRestore()
  setDebugSpy.mockRestore()
  setPrefixSpy.mockRestore()
})

describe('DevupUIRsbuildPlugin', () => {
  it('should export DevupUIRsbuildPlugin', () => {
    expect(DevupUI).toBeDefined()
  })

  it('should be a function', () => {
    expect(DevupUI).toBeInstanceOf(Function)
  })

  it('resolves imports to extraction names and depends on the modules read', async () => {
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      const plugin = DevupUI({ atomHoist: 0 })
      const transform = mock()
      await plugin.setup(createSetupContext({ transform }))
      const resolveModule = setModuleResolverSpy.mock.calls.at(-1)?.[0] as (
        specifier: string,
        importer: string,
      ) => { path: string } | undefined
      expect(resolveModule('./plugin.test', import.meta.path)?.path).toBe(
        import.meta.path,
      )
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ dependencies: ['/src/tokens.ts'] }),
      )
      const addDependency = mock()
      await transform.mock.calls[1][1]({
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: "import { Box } from '@devup-ui/react'",
        resourcePath: 'src/App.tsx',
        addDependency,
      })
      expect(addDependency).toHaveBeenCalledWith('/src/tokens.ts')
    } finally {
      setModuleResolverSpy.mockRestore()
    }
  })

  it('resolves imports with the conditions of the environment it transforms for', async () => {
    const root = fs.mkdtempSync(join(tmpdir(), 'devup-ui-rsbuild-conditions-'))
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      await Bun.write(
        join(root, 'node_modules/split/package.json'),
        JSON.stringify({
          exports: { browser: './browser.js', node: './node.js' },
        }),
      )
      await Bun.write(join(root, 'node_modules/split/browser.js'), 'browser')
      await Bun.write(join(root, 'node_modules/split/node.js'), 'node')
      const transform = mock()
      const modifyRspackConfig = mock()
      await DevupUI({ atomHoist: 0 }).setup(
        createSetupContext({ transform, modifyRspackConfig }),
      )
      for (const [name, condition] of [
        ['web', 'browser'],
        ['server', 'node'],
      ])
        for (const [modify] of modifyRspackConfig.mock.calls)
          modify(
            { resolve: { conditionNames: [condition] } },
            { environment: { name, entry: {} } },
          )
      codeExtractSpy.mockReturnValue(createCodeExtractResult())
      const resolved = async (name: string) => {
        await transform.mock.calls[1][1]({
          environment: { name },
          code: '',
          resourcePath: join(root, 'App.tsx'),
          addDependency: mock(),
          addMissingDependency: mock(),
        })
        const resolveModule = setModuleResolverSpy.mock.calls.at(-1)?.[0] as (
          specifier: string,
          importer: string,
        ) => { code: string } | undefined
        return resolveModule('split', join(root, 'App.tsx'))?.code
      }
      expect(await resolved('web')).toBe('browser')
      expect(await resolved('server')).toBe('node')
    } finally {
      setModuleResolverSpy.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  describe('project root', () => {
    async function setupAt(
      rootPath: string,
      options: Parameters<typeof DevupUI>[0] = {},
    ) {
      const transform = mock()
      writeFileSpy.mockClear()
      readFileSpy.mockClear()
      const { context } = createSetupContext()
      await DevupUI({ engine: 'wasm', atomHoist: 0, ...options }).setup(
        createSetupContext({ transform, context: { ...context, rootPath } }),
      )
      return {
        cssTest: transform.mock.calls[0]?.[0].test as string,
        written: writeFileSpy.mock.calls.map(([path]) => path),
      }
    }

    it('resolves the relative options against the Rsbuild root', async () => {
      const root = resolve('apps', 'web')
      const { cssTest, written } = await setupAt(root)

      expect(cssTest).toBe(join(root, 'df', 'devup-ui'))
      expect(written).toContain(join(root, 'df', '.gitignore'))
      expect(written).toContain(join(root, 'df', 'compat.d.ts'))
    })

    it('resolves relative user paths against the root', async () => {
      const root = resolve('apps', 'web')
      const devupFile = join(root, 'theme', 'devup.json')
      existsSyncSpy.mockImplementation((path: string) => path === devupFile)
      try {
        const { cssTest, written } = await setupAt(root, {
          devupFile: 'theme/devup.json',
          distDir: 'out',
          cssDir: 'out/css',
        })

        expect(cssTest).toBe(join(root, 'out', 'css'))
        expect(written).toContain(join(root, 'out', '.gitignore'))
        expect(readFileSpy).toHaveBeenCalledWith(devupFile, 'utf-8')
      } finally {
        existsSyncSpy.mockReturnValue(false)
      }
    })

    it("resolves imports with the Rsbuild root's tsconfig.json when started from a parent directory", async () => {
      // The tsconfig.json under the root is real here
      existsSyncSpy.mockImplementation(realExistsSync)
      const root = fs.mkdtempSync(join(tmpdir(), 'devup-ui-rsbuild-root-'))
      using setModuleResolver = spyOn(
        wasm,
        'setModuleResolver',
      ).mockReturnValue(undefined)
      try {
        await Bun.write(
          join(root, 'tsconfig.json'),
          JSON.stringify({
            compilerOptions: { paths: { '@root-fixture/*': ['./src/*'] } },
          }),
        )
        await Bun.write(join(root, 'src', 'tokens.ts'), 'export const a = 1')
        await setupAt(root)
        const resolveModule = setModuleResolver.mock.calls.at(-1)?.[0]
        assert(typeof resolveModule === 'function')
        expect(
          resolveModule('@root-fixture/tokens', join(root, 'src', 'App.tsx')),
        ).toEqual({
          path: join(root, 'src', 'tokens.ts'),
          code: 'export const a = 1',
        })
      } finally {
        existsSyncSpy.mockReturnValue(false)
        fs.rmSync(root, { recursive: true, force: true })
      }
    })

    it('keeps the paths as given when the root is the cwd', async () => {
      const { cssTest, written } = await setupAt(process.cwd())

      expect(cssTest).toBe(resolve('df', 'devup-ui'))
      expect(written).toContain(join('df', '.gitignore'))
    })

    it('falls back to the devup.json of the cwd with a warning', async () => {
      const warn = spyOn(console, 'warn').mockReturnValue(undefined)
      const cwdFile = resolve('devup.json')
      existsSyncSpy.mockImplementation((path: string) => path === cwdFile)
      try {
        const root = resolve('apps', 'rsbuild-fallback')
        const { written } = await setupAt(root)

        expect(readFileSpy).toHaveBeenCalledWith(cwdFile, 'utf-8')
        expect(written).toContain(join(root, 'df', '.gitignore'))
        expect(warn).toHaveBeenCalledTimes(1)
        expect(warn.mock.calls[0]?.[0]).toContain('devupFile')
      } finally {
        existsSyncSpy.mockReturnValue(false)
        warn.mockRestore()
      }
    })
  })

  it('should return a plugin object with correct name', async () => {
    const plugin = DevupUI()
    expect(plugin).toBeDefined()
    expect(plugin.name).toBe('devup-ui-rsbuild-plugin')
    expect(typeof plugin.setup).toBe('function')

    const transform = mock()
    const modifyRsbuildConfig = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig,
      }),
    )
    expect(transform).toHaveBeenCalled()
  })

  it('should write data files', async () => {
    readFileSpy.mockResolvedValueOnce(JSON.stringify({}))
    getThemeInterfaceSpy.mockReturnValue('interface code')
    existsSyncSpy.mockImplementation((path: string) => {
      if (path === 'devup.json') return true
      return false
    })
    const plugin = DevupUI()
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    const modifyRsbuildConfig = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig,
      }),
    )
  })

  it('should write data files without theme', async () => {
    readFileSpy.mockResolvedValueOnce(JSON.stringify({}))
    getThemeInterfaceSpy.mockReturnValue('')
    existsSyncSpy.mockImplementation((path: string) => {
      if (path === 'devup.json') return true
      return false
    })
    const plugin = DevupUI()
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    const modifyRsbuildConfig = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig,
      }),
    )
    expect(writeFileSyncSpy).not.toHaveBeenCalled()
  })

  it.each([
    ['rsbuild build', 'build'],
    ['an rsbuild without an action', undefined],
  ])('fails %s on a theme error', async (_name, action) => {
    const consoleErrorSpy = spyOn(console, 'error').mockReturnValue(undefined)
    try {
      const clash = new Error(
        "theme: color token 'card' and shadow token 'card' both become the CSS variable --card",
      )
      registerThemeSpy.mockImplementationOnce(() => {
        throw clash
      })
      existsSyncSpy.mockImplementation((path: string) => path === 'devup.json')
      const transform = mock()

      await expect(
        DevupUI().setup(
          createSetupContext({
            transform,
            context: { rootPath: process.cwd(), action },
          } as Partial<RsbuildSetupContext>),
        ),
      ).rejects.toBe(clash)

      expect(console.error).not.toHaveBeenCalled()
      expect(transform).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it.each([
    ['an Error', new Error('bad token'), '[devup-ui] bad token'],
    ['a thrown string', 'error', '[devup-ui] error'],
  ])(
    'reports a theme error that is %s in every dev compilation until it loads again',
    async (_name, thrown, message) => {
      const consoleErrorSpy = spyOn(console, 'error').mockReturnValue(undefined)
      const statSpy = spyOn(fsPromises, 'stat')
      const readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue(
        '@theme { --color-brand: #0af; }',
      )
      try {
        registerThemeSpy.mockImplementationOnce(() => {
          throw thrown
        })
        readFileSpy.mockResolvedValue(
          JSON.stringify({ tailwind: { css: 'tailwind.css' } }),
        )
        existsSyncSpy.mockImplementation(
          (path: string) => path === 'devup.json',
        )
        const modifyRspackConfig = mock()
        await DevupUI({ atomHoist: 0 }).setup(
          createSetupContext({
            modifyRspackConfig,
            context: { rootPath: process.cwd(), action: 'dev' },
          } as Partial<RsbuildSetupContext>),
        )
        expect(console.error).toHaveBeenCalledWith(thrown)
        expect(registerThemeSpy).toHaveBeenLastCalledWith({})

        const taps: Record<string, (...args: unknown[]) => unknown> = {}
        const tap =
          (hook: string) =>
          (_: unknown, fn: (...args: unknown[]) => unknown) => {
            taps[hook] = fn
          }
        const compiler = {
          options: {},
          rspack: {
            WebpackError: Error,
            Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 },
          },
          hooks: {
            run: { tap: tap('run') },
            watchRun: { tap: tap('watchRun') },
            invalid: { tap: tap('invalid') },
            thisCompilation: { tap: tap('start') },
          },
        }
        const config: { plugins?: { apply(compiler: unknown): void }[] } = {}
        modifyRspackConfig.mock.calls[0][0](config)
        const tapPromise = mock()
        config.plugins![0]!.apply({ hooks: { watchRun: { tapPromise } } })
        modifyRspackConfig.mock.calls[1][0](config, {
          environment: { name: 'web' },
        })
        config.plugins![1]!.apply(compiler)
        const compile = () => {
          const compilation = {
            errors: [] as Error[],
            assets: {},
            hooks: {
              finishModules: { tap: mock() },
              processAssets: { tap: mock() },
              needAdditionalPass: { tap: mock() },
            },
          }
          taps.start!(compilation)
          return compilation.errors.map((error) => error.message)
        }
        expect(compile()).toEqual([message])
        expect(compile()).toEqual([message])

        // The theme loads again once its files change
        const watchRun = tapPromise.mock.calls[0][1] as () => Promise<void>
        statSpy.mockResolvedValueOnce({ mtimeMs: 1 } as fs.Stats)
        await watchRun()
        expect(compile()).toEqual([message])
        statSpy.mockResolvedValueOnce({ mtimeMs: 2 } as fs.Stats)
        await watchRun()
        expect(compile()).toEqual([])
      } finally {
        consoleErrorSpy.mockRestore()
        statSpy.mockRestore()
        readFileSyncSpy.mockRestore()
        readFileSpy.mockResolvedValue('{}')
      }
    },
  )

  it('keeps a dev server running when a reload fails to register the theme', async () => {
    const consoleErrorSpy = spyOn(console, 'error').mockReturnValue(undefined)
    const statSpy = spyOn(fsPromises, 'stat')
    const readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue(
      '@theme { --color-brand: #0af; }',
    )
    try {
      readFileSpy.mockResolvedValue(
        JSON.stringify({ tailwind: { css: 'tailwind.css' } }),
      )
      existsSyncSpy.mockImplementation((path: string) => path === 'devup.json')
      const modifyRspackConfig = mock()
      // A build run: only its first load fails the build
      await DevupUI({}).setup(createSetupContext({ modifyRspackConfig }))
      const config: { plugins?: { apply: (compiler: unknown) => void }[] } = {}
      modifyRspackConfig.mock.calls[0][0](config)
      const tapPromise = mock()
      config.plugins?.[0].apply({ hooks: { watchRun: { tapPromise } } })
      const watchRun = tapPromise.mock.calls[0][1] as () => Promise<void>
      const failure = new Error('bad token')
      registerThemeSpy.mockImplementationOnce(() => {
        throw failure
      })

      statSpy.mockResolvedValueOnce({ mtimeMs: 1 } as fs.Stats)
      await watchRun()
      statSpy.mockResolvedValueOnce({ mtimeMs: 2 } as fs.Stats)
      await watchRun()

      expect(console.error).toHaveBeenCalledWith(failure)
      expect(registerThemeSpy).toHaveBeenLastCalledWith({})
    } finally {
      consoleErrorSpy.mockRestore()
      statSpy.mockRestore()
      readFileSyncSpy.mockRestore()
      readFileSpy.mockResolvedValue('{}')
    }
  })

  it('should not register css transform', async () => {
    const plugin = DevupUI({
      extractCss: false,
    })
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    await plugin.setup(
      createSetupContext({
        transform,
      }),
    )
    expect(transform).not.toHaveBeenCalled()
  })

  it('should accept custom options', () => {
    const customOptions = {
      package: '@custom/devup-ui',
      cssFile: './custom.css',
      devupPath: './custom-df',
      interfacePath: './custom-interface',
      extractCss: false,
      debug: true,
      include: ['src/**/*'],
    }

    const plugin = DevupUI(customOptions)
    expect(plugin).toBeDefined()
    expect(plugin.name).toBe('devup-ui-rsbuild-plugin')
  })
  it('should transform css', async () => {
    const plugin = DevupUI({ atomHoist: 0 })
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    const modifyRsbuildConfig = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig,
      }),
    )
    expect(transform).toHaveBeenCalled()
    expect(transform).toHaveBeenCalledWith(
      {
        test: pluginUtils.SOURCE_FILE_REGEX,
      },
      expect.any(Function),
    )

    const getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('file css')
    try {
      expect(
        transform.mock.calls[0][1]({
          code: '/* placeholder */',
          resourcePath: resolve('df', 'devup-ui', 'devup-ui-1.css'),
          environment: { name: 'web' },
        }),
      ).toBe('file css')
      // A file's stylesheet imports the shared base
      expect(getCssSpy).toHaveBeenCalledWith(1, true)
    } finally {
      getCssSpy.mockRestore()
    }
  })
  it('extracts MDX in a post transform, after the MDX loader compiled it', async () => {
    const transform = mock()
    await DevupUI().setup(
      createSetupContext({ transform, modifyRsbuildConfig: mock() }),
    )
    const source = transform.mock.calls.find(
      ([descriptor]) => descriptor.test === pluginUtils.SOURCE_FILE_REGEX,
    )
    const mdx = transform.mock.calls.find(
      ([descriptor]) => descriptor.order === 'post',
    )
    expect(mdx?.[0]).toEqual({ test: /\.mdx$/i, order: 'post' })
    expect(mdx?.[1]).toBe(source?.[1])
  })

  it('should transform code', async () => {
    const plugin = DevupUI()
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    const modifyRsbuildConfig = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig,
      }),
    )
    expect(transform).toHaveBeenCalled()
    expect(transform).toHaveBeenCalledWith(
      {
        test: pluginUtils.SOURCE_FILE_REGEX,
      },
      expect.any(Function),
    )

    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div></div>',
        css: '',
        cssFile: 'devup-ui.css',
      }),
    )
    await expect(
      transform.mock.calls[1][1]({
        addDependency: mock(),
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: `import { Box } from '@devup-ui/react'
const App = () => <Box></Box>`,
        resourcePath: 'src/App.tsx',
      }),
    ).resolves.toEqual({
      code: '<div></div>',
      map: undefined,
    })
    await expect(
      transform.mock.calls[1][1]({
        addDependency: mock(),
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: `import { Box } from '@devup-ui/react'
const App = () => <Box></Box>`,
        resourcePath: 'node_modules/@wrong-ui/react/index.tsx',
      }),
    ).resolves.toEqual(
      `import { Box } from '@devup-ui/react'
const App = () => <Box></Box>`,
    )
  })
  it('transforms a file that reaches Devup UI only through a project module', async () => {
    const source = `import { Box } from './ui'
export const a = <Box bg="red" />`
    const plugin = DevupUI()
    const transform = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig: mock(),
      }),
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: '',
        cssFile: 'devup-ui.css',
      }),
    )
    await expect(
      transform.mock.calls[1][1]({
        addDependency: mock(),
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: source,
        resourcePath: 'src/App.tsx',
      }),
    ).resolves.toEqual({
      code: '<div className="a" />',
      map: undefined,
    })
    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
  })

  it('transforms a file that only the Emotion css prop compiles (pragma, no Devup UI import)', async () => {
    const source = `/** @jsxImportSource @emotion/react */
export const a = <div css={{ color: 'red' }} />`
    const plugin = DevupUI()
    const transform = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig: mock(),
      }),
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: '',
        cssFile: 'devup-ui.css',
      }),
    )
    await expect(
      transform.mock.calls[1][1]({
        addDependency: mock(),
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: source,
        resourcePath: 'src/App.tsx',
      }),
    ).resolves.toEqual({
      code: '<div className="a" />',
      map: undefined,
    })
    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
  })
  it.each(
    createTestMatrix({
      updatedBaseStyle: [true, false],
    }),
  )('should transform with include', async (options) => {
    const plugin = DevupUI({
      include: ['lib'],
    })
    expect(plugin).toBeDefined()
    expect(plugin.setup).toBeDefined()
    const transform = mock()
    await plugin.setup(
      createSetupContext({
        transform,
        modifyRsbuildConfig: mock(),
      }),
    )
    expect(transform).toHaveBeenCalled()
    expect(transform).toHaveBeenCalledWith(
      {
        test: pluginUtils.SOURCE_FILE_REGEX,
      },
      expect.any(Function),
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div></div>',
        css: '.devup-ui-1 { color: red; }',
        cssFile: 'devup-ui.css',
        map: undefined,
        updatedBaseStyle: options.updatedBaseStyle,
      }),
    )
    const ret = await transform.mock.calls[1][1]({
      addDependency: mock(),
      addMissingDependency: mock(),
      environment: { name: 'web' },
      code: `import { Box } from '@devup-ui/react'
const App = () => <Box></Box>`,
      resourcePath: 'src/App.tsx',
    })
    expect(ret).toEqual({
      code: '<div></div>',
      map: undefined,
    })

    expect(writeFileSpy).toHaveBeenCalledWith(
      resolve('df', 'devup-ui', 'devup-ui.css'),
      wasm.getCss(null, false),
      'utf-8',
    )

    const ret1 = await transform.mock.calls[1][1]({
      addDependency: mock(),
      addMissingDependency: mock(),
      environment: { name: 'web' },
      code: `import { Box } from '@devup-ui/react'
const App = () => <Box></Box>`,
      resourcePath: 'node_modules/@devup-ui/react/index.tsx',
    })
    expect(ret1).toEqual({
      code: `<div></div>`,
      map: undefined,
    })
  })
  it('reads the Tailwind CSS again when it changes and compiles every module again', async () => {
    const readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue(
      '@theme { --color-brand: #0af; }',
    )
    const statSpy = spyOn(fsPromises, 'stat')
    readFileSpy.mockResolvedValue(
      JSON.stringify({ tailwind: { css: 'tailwind.css' } }),
    )
    existsSyncSpy.mockImplementation((path: string) => path === 'devup.json')
    const modifyRspackConfig = mock()
    const transform = mock()
    await DevupUI({}).setup(
      createSetupContext({ modifyRspackConfig, transform }),
    )

    const config: { plugins?: { apply: (compiler: unknown) => void }[] } = {}
    modifyRspackConfig.mock.calls[0][0](config)
    const tapPromise = mock()
    config.plugins?.[0].apply({ hooks: { watchRun: { tapPromise } } })
    const watchRun = tapPromise.mock.calls[0][1] as () => Promise<void>
    registerThemeSpy.mockClear()

    statSpy.mockResolvedValueOnce({ mtimeMs: 1 } as fs.Stats)
    await watchRun()
    expect(registerThemeSpy).not.toHaveBeenCalled()
    statSpy.mockResolvedValueOnce({ mtimeMs: 1 } as fs.Stats)
    await watchRun()
    expect(registerThemeSpy).not.toHaveBeenCalled()
    statSpy.mockResolvedValueOnce({ mtimeMs: 2 } as fs.Stats)
    createPlugin({ engine: 'native' })
    await watchRun()
    expect(registerThemeSpy).toHaveBeenCalledWith({
      tailwindCss: '@theme { --color-brand: #0af; }',
    })
    statSpy.mockRejectedValueOnce(new Error('gone'))
    registerThemeSpy.mockClear()
    await watchRun()
    expect(registerThemeSpy).toHaveBeenCalled()

    codeExtractSpy.mockReturnValue(createCodeExtractResult())
    const addDependency = mock()
    await transform.mock.calls[1][1]({
      addMissingDependency: mock(),
      environment: { name: 'web' },
      code: "import { Box } from '@devup-ui/react'",
      resourcePath: 'src/App.tsx',
      addDependency,
    })
    expect(addDependency).toHaveBeenCalledWith(resolve('tailwind.css'))
    statSpy.mockRestore()
    readFileSyncSpy.mockRestore()
    readFileSpy.mockResolvedValue('{}')
  })
  it('watches the configs devup.json extends and reloads when one changes or is deleted', async () => {
    const base = resolve('themes/base.json')
    const statSpy = spyOn(fsPromises, 'stat')
    try {
      const present = new Set(['devup.json', base])
      existsSyncSpy.mockImplementation(
        (path: string) => present.has(path) || path === resolve('devup.json'),
      )
      readFileSpy.mockImplementation(async (path: string) =>
        path === 'devup.json'
          ? JSON.stringify({ extends: ['./themes/base.json'] })
          : JSON.stringify({
              theme: { colors: { default: { primary: '#123456' } } },
            }),
      )
      const stamps = new Map([
        [resolve('devup.json'), 1],
        [base, 1],
      ])
      statSpy.mockImplementation(async (path: fs.PathLike) => {
        const mtimeMs = stamps.get(String(path))
        if (mtimeMs === undefined) throw new Error('gone')
        return { mtimeMs } as fs.Stats
      })
      const modifyRspackConfig = mock()
      const transform = mock()
      await DevupUI({}).setup(
        createSetupContext({ modifyRspackConfig, transform }),
      )
      const config: { plugins?: { apply: (compiler: unknown) => void }[] } = {}
      modifyRspackConfig.mock.calls[0][0](config)
      const tapPromise = mock()
      config.plugins?.[0].apply({ hooks: { watchRun: { tapPromise } } })
      const watchRun = tapPromise.mock.calls[0][1] as () => Promise<void>

      await watchRun()
      registerThemeSpy.mockClear()
      await watchRun()
      expect(registerThemeSpy).not.toHaveBeenCalled()
      stamps.set(base, 2)
      await watchRun()
      expect(registerThemeSpy).toHaveBeenCalledTimes(1)
      present.delete(base)
      stamps.delete(base)
      await watchRun()
      expect(registerThemeSpy).toHaveBeenCalledTimes(2)

      // Every module depends on the configs; a deleted one is watched for
      // being added again
      codeExtractSpy.mockReturnValue(createCodeExtractResult())
      const addDependency = mock()
      const addMissingDependency = mock()
      await transform.mock.calls[1][1]({
        environment: { name: 'web' },
        code: "import { Box } from '@devup-ui/react'",
        resourcePath: 'src/App.tsx',
        addDependency,
        addMissingDependency,
      })
      expect(addDependency).toHaveBeenCalledWith(resolve('devup.json'))
      expect(addMissingDependency).toHaveBeenCalledWith(base)
    } finally {
      statSpy.mockRestore()
      readFileSpy.mockResolvedValue('{}')
    }
  })
  it('registers the text of the Tailwind CSS with the theme', async () => {
    const readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue(
      '@theme { --color-brand: #0af; }',
    )
    readFileSpy.mockResolvedValue(
      JSON.stringify({ tailwind: { css: 'tailwind.css' } }),
    )
    existsSyncSpy.mockImplementation((path: string) => path === 'devup.json')

    await DevupUI({}).setup(createSetupContext())

    expect(registerThemeSpy).toHaveBeenCalledWith({
      tailwindCss: '@theme { --color-brand: #0af; }',
    })
    readFileSyncSpy.mockRestore()
    readFileSpy.mockResolvedValue('{}')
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
    const plugin = DevupUI({ singleCss: options.singleCss, atomHoist: 0 })
    await plugin.setup(createSetupContext())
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

    const modifyRsbuildConfig = mock()
    await plugin.setup(createSetupContext({ modifyRsbuildConfig }))
    if (options.getDefaultTheme) {
      expect(modifyRsbuildConfig).toHaveBeenCalledWith(expect.any(Function))
      const config = {
        source: {
          define: {},
        },
      }
      modifyRsbuildConfig.mock.calls[0][0](config)
      expect(config).toEqual({
        source: {
          define: {
            'process.env.DEVUP_UI_DEFAULT_THEME': JSON.stringify(
              options.getDefaultTheme,
            ),
          },
        },
      })
    } else {
      expect(modifyRsbuildConfig).toHaveBeenCalledWith(expect.any(Function))
      const config = {
        source: {
          define: {},
        },
      }
      modifyRsbuildConfig.mock.calls[0][0](config)
      expect(config).toEqual({
        source: {
          define: {},
        },
      })
    }
  })

  it('overwrites theme.d.ts when the theme has no tokens and creates cssDir before writing into it', async () => {
    getThemeInterfaceSpy.mockReturnValue('')
    const cssDir = resolve('df', 'devup-ui')
    let made = false
    mkdirSpy.mockImplementation(
      () =>
        new Promise<undefined>((done) =>
          setTimeout(() => {
            made = true
            done(undefined)
          }, 5),
        ),
    )
    const writtenAfterMkdir = new Map<string, boolean>()
    writeFileSpy.mockImplementation((path: string) => {
      writtenAfterMkdir.set(path, made)
      return Promise.resolve()
    })
    const plugin = DevupUI({ atomHoist: 0 })
    await plugin.setup(createSetupContext())
    expect(writeFileSpy).toHaveBeenCalledWith(
      join('df', 'theme.d.ts'),
      '',
      'utf-8',
    )
    expect(mkdirSpy).toHaveBeenCalledWith(cssDir, { recursive: true })
    expect(writtenAfterMkdir.get(join(cssDir, 'devup-ui.css'))).toBe(true)
  })

  it('should call setPrefix when prefix option is provided', async () => {
    const plugin = DevupUI({ prefix: 'my-prefix' })
    await plugin.setup(
      createSetupContext({
        transform: mock(),
        modifyRsbuildConfig: mock(),
      }),
    )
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
      await DevupUI({ licenseBanner }).setup(createSetupContext())
      expect(setLicenseBanner).toHaveBeenCalledWith(expected)
    },
  )

  describe('deterministic file numbering', () => {
    it('sets the prefix every time, even without one', async () => {
      setPrefixSpy.mockClear()
      await DevupUI().setup(createSetupContext())
      expect(setPrefixSpy).toHaveBeenCalledWith(null)
    })
  })
  describe('atomHoist pre-pass', () => {
    let buildCanonicalMapSpy: ReturnType<typeof spyOn>
    let computeFileReachSpy: ReturnType<typeof spyOn>
    let importCanonicalMapSpy: ReturnType<typeof spyOn>
    let importFileRoutesSpy: ReturnType<typeof spyOn>
    let setAtomHoistSpy: ReturnType<typeof spyOn>
    let getCssSpy: ReturnType<typeof spyOn>

    function spies() {
      buildCanonicalMapSpy = spyOn(
        pluginUtils,
        'buildCanonicalMap',
      ).mockReturnValue({})
      computeFileReachSpy = spyOn(
        pluginUtils,
        'computeFileReach',
      ).mockReturnValue({})
      importCanonicalMapSpy = spyOn(wasm, 'importCanonicalMap').mockReturnValue(
        undefined,
      )
      importFileRoutesSpy = spyOn(wasm, 'importFileRoutes').mockReturnValue(
        undefined,
      )
      setAtomHoistSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(undefined)
      getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('CSS')
    }
    /** Set the plugin up and start the build, which installs the graph */
    async function setupAndBuild(
      options: Parameters<typeof DevupUI>[0],
      overrides: Partial<RsbuildSetupContext> = {},
    ) {
      const onBeforeBuild = mock()
      await DevupUI(options).setup(
        createSetupContext({ ...overrides, onBeforeBuild }),
      )
      onBeforeBuild.mock.calls[0][0]({ environments: {} })
    }

    afterEach(() => {
      buildCanonicalMapSpy?.mockRestore()
      computeFileReachSpy?.mockRestore()
      importCanonicalMapSpy?.mockRestore()
      importFileRoutesSpy?.mockRestore()
      setAtomHoistSpy?.mockRestore()
      getCssSpy?.mockRestore()
    })

    it('does nothing when atomHoist is explicitly zero', async () => {
      spies()
      await DevupUI({ atomHoist: 0 }).setup(
        createSetupContext({ transform: mock(), modifyRsbuildConfig: mock() }),
      )
      expect(buildCanonicalMapSpy).not.toHaveBeenCalled()
      expect(setAtomHoistSpy).not.toHaveBeenCalled()
      expect(importFileRoutesSpy).not.toHaveBeenCalled()
    })

    describe('default regressions', () => {
      it.each([
        ['omitted', {}],
        ['undefined', { atomHoist: undefined }],
      ])(
        'matches explicit 2 on two routes when atomHoist is %s',
        async (_label, options) => {
          // Given: explicit 2 installs the known two-route reach.
          spies()
          const reach = {
            '/p/src/shared.tsx': [0, 1],
            '/p/src/a.tsx': [0],
            '/p/src/b.tsx': [1],
          }
          computeFileReachSpy.mockReturnValue(reach)
          await setupAndBuild({ atomHoist: 2 })
          const explicitReach = [...importFileRoutesSpy.mock.calls]
          expect(explicitReach).toEqual([[reach]])
          expect(setAtomHoistSpy).toHaveBeenCalledWith(2)
          importFileRoutesSpy.mockClear()
          setAtomHoistSpy.mockClear()
          // When: the option is defaulted.
          await setupAndBuild(options)
          // Then: the same plan is installed at threshold 2.
          expect(importFileRoutesSpy.mock.calls).toEqual(explicitReach)
          expect(setAtomHoistSpy.mock.calls).toEqual([[2]])
        },
      )

      it.each([0, -1, NaN, Infinity, -Infinity])(
        'keeps legacy OFF for atomHoist %s',
        async (atomHoist) => {
          // Given: a valid two-route fixture.
          spies()
          computeFileReachSpy.mockReturnValue({
            '/p/a.tsx': [0],
            '/p/b.tsx': [1],
          })
          // When: the caller explicitly disables atom mode.
          await setupAndBuild({ atomHoist })
          // Then: the atom-only pre-pass has no side effects.
          expect(buildCanonicalMapSpy).not.toHaveBeenCalled()
          expect(computeFileReachSpy).not.toHaveBeenCalled()
          expect(importFileRoutesSpy).not.toHaveBeenCalled()
          expect(setAtomHoistSpy).not.toHaveBeenCalled()
        },
      )

      it('preserves a custom threshold above the minimum', async () => {
        // Given: two routes and a custom threshold.
        spies()
        computeFileReachSpy.mockReturnValue({
          '/p/a.tsx': [0],
          '/p/b.tsx': [1],
        })
        // When: setup requests threshold 3.
        await setupAndBuild({ atomHoist: 3 })
        // Then: the threshold is not replaced by the default.
        expect(setAtomHoistSpy.mock.calls).toEqual([[3]])
      })

      it.each([
        ['omitted', {}],
        ['undefined', { atomHoist: undefined }],
        ['enabled', { atomHoist: 2 }],
      ])(
        'ignores %s atomHoist before IDs imports and splitChunks in actual singleCss mode',
        async (_label, options) => {
          // Given: real registered config/source/CSS hooks with a two-route fixture.
          spies()
          computeFileReachSpy.mockReturnValue({
            '/p/a.tsx': [0],
            '/p/b.tsx': [1],
          })
          codeExtractSpy.mockReturnValue(
            createCodeExtractResult({ cssFile: '' }),
          )
          const resourcePath = resolve('src', 'a.tsx')
          const run = async (policy: Parameters<typeof DevupUI>[0]) => {
            const transform = mock()
            const modifyRsbuildConfig = mock()
            await DevupUI({ ...policy, singleCss: true }).setup(
              createSetupContext({ transform, modifyRsbuildConfig }),
            )
            const config = { tools: { rspack: mock() } }
            const userRspack = config.tools.rspack
            modifyRsbuildConfig.mock.calls[0][0](config)
            await transform.mock.calls[1][1]({
              addMissingDependency: mock(),
              environment: { name: 'web' },
              code: 'source',
              resourcePath,
              addDependency: mock(),
            })
            transform.mock.calls[0][1]({
              resourcePath: resolve('df', 'devup-ui', 'devup-ui-3.css'),
              environment: { name: 'web' },
            })
            expect(config.tools.rspack).toBe(userRspack)
          }
          codeExtractSpy.mockClear()
          await run({ atomHoist: 0 })
          const offExtractions = [...codeExtractSpy.mock.calls]
          codeExtractSpy.mockClear()
          // When: only the requested atom option changes from explicit OFF.
          await run(options)
          // Then: no planning, native IDs/import flags and legacy stylesheet policy remain.
          expect(buildCanonicalMapSpy).not.toHaveBeenCalled()
          expect(importCanonicalMapSpy).not.toHaveBeenCalled()
          expect(computeFileReachSpy).not.toHaveBeenCalled()
          expect(importFileRoutesSpy).not.toHaveBeenCalled()
          expect(setAtomHoistSpy).not.toHaveBeenCalled()
          expect(codeExtractSpy.mock.calls).toEqual(offExtractions)
          expect(codeExtractSpy).toHaveBeenCalledWith(
            resourcePath,
            'source',
            '@devup-ui/react',
            expect.stringMatching(/^\.\//),
            true,
            false,
            true,
            expect.anything(),
          )
          expect(getCssSpy).toHaveBeenLastCalledWith(3, true)
        },
      )
    })

    it('plans hoisting once over one graph of the entries, the src and app roots and the included packages', async () => {
      spies()
      const project = fs.mkdtempSync(join(tmpdir(), 'devup-ui-rsbuild-roots-'))
      existsSyncSpy.mockImplementation((path) => realExistsSync(String(path)))
      using _reserve = spyOn(wasm, 'reserveClassSlots').mockReturnValue(
        undefined,
      )
      try {
        for (const [path, code] of [
          [
            'index.tsx',
            "import './lib/view'\nimport '@slot/ui'\nimport './node_modules/other/index.js'",
          ],
          ['node_modules/other/index.js', 'export {}'],
          ['node_modules/runtime/index.js', 'export {}'],
          ['lib/view.tsx', 'export const view = 1'],
          ['app/a.tsx', 'export {}'],
          ['src/b.tsx', 'export {}'],
          [
            'node_modules/@slot/ui/package.json',
            JSON.stringify({ name: '@slot/ui', main: 'index.js' }),
          ],
          ['node_modules/@slot/ui/index.js', 'export const ui = 1'],
        ])
          await Bun.write(join(project, path), code)
        const onBeforeBuild = mock()
        const modifyRspackConfig = mock()
        await DevupUI({ atomHoist: 2, include: ['@slot/ui'] }).setup(
          createSetupContext({
            onBeforeBuild,
            modifyRspackConfig,
            context: { rootPath: project },
          }),
        )
        // The environment's compiler, with the entry Rsbuild resolved
        const config: { plugins?: { apply(compiler: unknown): void }[] } = {}
        modifyRspackConfig.mock.calls[1][0](config, {
          environment: { name: 'web' },
        })
        config.plugins![0]!.apply({
          // A bundler runtime entry adds no route
          options: {
            entry: { main: ['./index.tsx', './node_modules/runtime/index.js'] },
            context: project,
          },
          hooks: {
            run: { tap: mock() },
            watchRun: { tap: mock() },
            invalid: { tap: mock() },
            thisCompilation: { tap: mock() },
          },
        })
        onBeforeBuild.mock.calls[0][0]({ environments: {} })
        const [{ graph }] = buildCanonicalMapSpy.mock.calls.at(-1) as [
          { graph: { files: string[] } },
        ]
        // An entry outside `src` and `app` and its imports count too
        expect(new Set(graph.files)).toEqual(
          new Set(
            [
              'app/a.tsx',
              'index.tsx',
              'lib/view.tsx',
              'node_modules/@slot/ui/index.js',
              'src/b.tsx',
            ].map((path) => join(project, path)),
          ),
        )
        // The routes are the entries
        expect(computeFileReachSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            graph,
            srcDir: project,
            entries: [join(project, 'index.tsx')],
          }),
        )
        // Another discovery never plans again
        onBeforeBuild.mock.calls[0][0]({ environments: {} })
        expect(buildCanonicalMapSpy).toHaveBeenCalledTimes(1)
      } finally {
        existsSyncSpy.mockReturnValue(false)
        fs.rmSync(project, { recursive: true, force: true })
      }
    })

    it('composes collapse + hoist and folds reach onto the canonical bucket', async () => {
      spies()
      buildCanonicalMapSpy.mockReturnValue({
        '/p/src/child.tsx': '/p/src/parent.tsx',
        '/p/src/glob.tsx': '@global',
      })
      computeFileReachSpy.mockReturnValue({
        '/p/src/parent.tsx': [0, 1],
        '/p/src/child.tsx': [0],
        '/p/src/glob.tsx': [0, 1],
        '/p/src/r1.tsx': [1],
      })
      await setupAndBuild({ atomHoist: 2 })
      // rsbuild passes absolute resourcePath -> keyBy absolute
      expect(buildCanonicalMapSpy).toHaveBeenCalledWith(
        expect.objectContaining({ keyBy: 'absolute' }),
      )
      expect(importCanonicalMapSpy).toHaveBeenCalled()
      expect(importFileRoutesSpy).toHaveBeenCalledWith({
        '/p/src/parent.tsx': [0, 1],
        '/p/src/r1.tsx': [1],
      })
      expect(setAtomHoistSpy).toHaveBeenCalledWith(2)
    })

    it('clamps the threshold to a minimum of 2', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({
        '/p/src/a.tsx': [0],
        '/p/src/b.tsx': [1],
      })
      await setupAndBuild({ atomHoist: 1 })
      expect(setAtomHoistSpy).toHaveBeenCalledWith(2)
    })

    it('stays off when fewer than two routes are reachable', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({ '/p/src/a.tsx': [0] })
      await setupAndBuild({ atomHoist: 2 })
      expect(setAtomHoistSpy).not.toHaveBeenCalled()
    })

    it('swallows pre-pass errors (atom hoisting stays off)', async () => {
      spies()
      buildCanonicalMapSpy.mockImplementation(() => {
        throw new Error('boom')
      })
      using warn = spyOn(console, 'warn').mockReturnValue(undefined)
      await setupAndBuild({ atomHoist: 2 })
      expect(setAtomHoistSpy).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledWith(
        '[devup-ui] Rsbuild import graph failed: boom. Atom hoisting is off, so atoms several routes share are not moved into the shared stylesheet.',
      )
    })

    it('serves per-route getCss(fileNum) for css imports in atom mode', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({
        '/p/src/a.tsx': [0],
        '/p/src/b.tsx': [1],
      })
      getCssSpy.mockImplementation(
        (fileNum: number | null) => `CSS_FOR_${String(fileNum)}`,
      )
      const transform = mock()
      await DevupUI({ atomHoist: 2 }).setup(
        createSetupContext({ transform, modifyRsbuildConfig: mock() }),
      )
      // calls[0] is the cssDir transform; route chunk + base served as separate
      // modules (the entry code imports both), so each is getCss(fileNum, false).
      const servedChunk = transform.mock.calls[0][1]({
        code: '',
        resourcePath: resolve('df', 'devup-ui', 'devup-ui-3.css'),
        environment: { name: 'web' },
      })
      expect(servedChunk).toBe('CSS_FOR_3')
      expect(getCssSpy).toHaveBeenCalledWith(3, false)
      const servedBase = transform.mock.calls[0][1]({
        code: '',
        resourcePath: resolve('df', 'devup-ui', 'devup-ui.css'),
        environment: { name: 'web' },
      })
      expect(servedBase).toBe('CSS_FOR_null')
      expect(getCssSpy).toHaveBeenCalledWith(null, false)
    })

    it('extracts with posix filename + relative cssDir in atom mode', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({
        '/p/src/a.tsx': [0],
        '/p/src/b.tsx': [1],
      })
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ code: '<div></div>', cssFile: '' }),
      )
      const transform = mock()
      await DevupUI({ atomHoist: 2 }).setup(
        createSetupContext({ transform, modifyRsbuildConfig: mock() }),
      )
      // calls[1] is the source transform; atom mode posix-normalizes the
      // filename and passes a relative cssDir + import_main_css_in_code=true.
      await transform.mock.calls[1][1]({
        addDependency: mock(),
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: `import { Box } from '@devup-ui/react'\nconst A = () => <Box w="1px" />`,
        resourcePath: 'src/App.tsx',
      })
      const call = codeExtractSpy.mock.calls.at(-1)!
      expect(call[0]).toBe('src/App.tsx') // posix-normalized (already posix here)
      expect(typeof call[3]).toBe('string')
      expect((call[3] as string).startsWith('./')).toBe(true) // relative cssDir
      expect(call[5]).toBe(true) // import_main_css_in_code
      expect(call[6]).toBe(false) // import_main_css_in_css
    })

    it('injects a shared-css splitChunks cacheGroup in atom mode', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({
        '/p/src/a.tsx': [0],
        '/p/src/b.tsx': [1],
      })
      const modifyRsbuildConfig = mock()
      await DevupUI({ atomHoist: 2 }).setup(
        createSetupContext({ transform: mock(), modifyRsbuildConfig }),
      )
      // prev undefined -> tools.rspack is the single injector function
      const cfg = {} as { tools?: { rspack?: unknown } }
      modifyRsbuildConfig.mock.calls[0][0](cfg)
      const inject = cfg.tools?.rspack as (c: unknown) => void
      expect(typeof inject).toBe('function')
      // applying it adds the cacheGroup when splitChunks is an object
      const rspackCfg = {
        optimization: {
          splitChunks: {} as {
            cacheGroups?: Record<string, { type?: string }>
          },
        },
      }
      inject(rspackCfg)
      expect(
        rspackCfg.optimization.splitChunks.cacheGroups?.devupUiShared.type,
      ).toBe('css/mini-extract')
      // no optimization or splitChunks yet -> the group is still added
      const rspackCfg2 = {} as {
        optimization?: {
          splitChunks?: { cacheGroups?: Record<string, { type?: string }> }
        }
      }
      inject(rspackCfg2)
      expect(
        rspackCfg2.optimization?.splitChunks?.cacheGroups?.devupUiShared.type,
      ).toBe('css/mini-extract')
      // splitChunks false (chunk splitting off on purpose) -> left as it is
      const rspackCfg3 = { optimization: { splitChunks: false } }
      inject(rspackCfg3)
      expect(rspackCfg3.optimization.splitChunks).toBe(false)
    })

    it('composes the cacheGroup with existing tools.rspack (function then array)', async () => {
      spies()
      computeFileReachSpy.mockReturnValue({
        '/p/src/a.tsx': [0],
        '/p/src/b.tsx': [1],
      })
      const modifyFn = mock()
      await DevupUI({ atomHoist: 2 }).setup(
        createSetupContext({
          transform: mock(),
          modifyRsbuildConfig: modifyFn,
        }),
      )
      const prevFn = mock()
      const cfgFn = { tools: { rspack: prevFn as unknown } }
      modifyFn.mock.calls[0][0](cfgFn)
      expect(Array.isArray(cfgFn.tools.rspack)).toBe(true)
      expect((cfgFn.tools.rspack as unknown[])[0]).toBe(prevFn)

      const modifyArr = mock()
      await DevupUI({ atomHoist: 2 }).setup(
        createSetupContext({
          transform: mock(),
          modifyRsbuildConfig: modifyArr,
        }),
      )
      const prevArr = [mock()] as unknown[]
      const cfgArr = { tools: { rspack: prevArr as unknown } }
      modifyArr.mock.calls[0][0](cfgArr)
      expect((cfgArr.tools.rspack as unknown[]).length).toBe(2)
    })
  })

  describe('stylesheets built too early', () => {
    let getCssSpy: ReturnType<typeof spyOn>
    let readFileSyncSpy: ReturnType<typeof spyOn>
    let computeReachableFilesSpy: ReturnType<typeof spyOn>

    afterEach(() => {
      getCssSpy.mockRestore()
      readFileSyncSpy.mockRestore()
      computeReachableFilesSpy.mockRestore()
      existsSyncSpy.mockReturnValue(false)
    })

    async function setup(options: Parameters<typeof DevupUI>[0] = {}) {
      getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('before')
      readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue('source')
      computeReachableFilesSpy = spyOn(
        pluginUtils,
        'computeReachableFiles',
      ).mockReturnValue([resolve('src', 'App.tsx')])
      codeExtractSpy.mockReturnValue(createCodeExtractResult())
      const transform = mock()
      const onBeforeBuild = mock()
      const modifyRspackConfig = mock()
      await DevupUI(options).setup(
        createSetupContext({ transform, onBeforeBuild, modifyRspackConfig }),
      )
      const config: { plugins?: { apply(compiler: unknown): void }[] } = {}
      modifyRspackConfig.mock.calls[1][0](config, {
        environment: { name: 'web' },
      })
      const taps: Record<string, (...args: unknown[]) => unknown> = {}
      const tap =
        (hook: string) => (_: unknown, fn: (...args: unknown[]) => unknown) => {
          taps[hook] = fn
        }
      const compiler = {
        options: {},
        watchMode: false,
        modifiedFiles: new Set<string>(),
        rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
        hooks: {
          run: { tap: tap('run') },
          watchRun: { tap: tap('watchRun') },
          invalid: { tap: tap('invalid') },
          thisCompilation: { tap: tap('start') },
        },
      }
      config.plugins![0]!.apply(compiler)
      const compilation = {
        assets: { 'index.js': {} },
        deleteAsset: mock(),
        hooks: {
          finishModules: { tap: tap('finishModules') },
          processAssets: { tap: tap('processAssets') },
          needAdditionalPass: { tap: tap('needAdditionalPass') },
        },
      }
      const serve = (resourcePath: string) =>
        transform.mock.calls[0][1]({
          resourcePath,
          environment: { name: 'web' },
        })
      return {
        onBeforeBuild,
        compiler,
        compilation,
        taps,
        serve,
        transform,
      }
    }

    it.each([
      ['A', 'B'],
      ['B', 'A'],
    ])(
      'writes stylesheet bytes when sources run %s then %s',
      async (first, second) => {
        // Given
        const { transform } = await setup({ singleCss: true })
        const css = '.a{color:red}.b{color:blue}'
        getCssSpy.mockReturnValue(css)
        writeFileSpy.mockClear()
        // When
        for (const name of [first, second]) {
          await transform.mock.calls[1][1]({
            addMissingDependency: mock(),
            environment: { name: 'web' },
            code: 'source',
            resourcePath: resolve('src', `${name}.tsx`),
            addDependency: mock(),
          })
        }
        // Then
        expect(writeFileSpy.mock.calls.at(-1)).toEqual([
          resolve('df', 'devup-ui', 'devup-ui.css'),
          css,
          'utf-8',
        ])
      },
    )

    it('extracts the files the entries reach before building', async () => {
      const { onBeforeBuild } = await setup({ atomHoist: 0 })
      codeExtractSpy.mockClear()
      onBeforeBuild.mock.calls[0][0]({
        environments: {
          web: {
            entry: {
              a: './src/a.tsx',
              b: ['./src/b.tsx'],
              c: { import: './src/c.tsx' },
              d: { import: ['./src/d.tsx'] },
            },
          },
        },
      })
      // The configured entries of each environment, with the ones the
      // reservation resolved (none here)
      expect(computeReachableFilesSpy).toHaveBeenCalledWith({
        srcDir: process.cwd(),
        entries: ['a', 'b', 'c', 'd'].map((name) =>
          resolve(process.cwd(), `./src/${name}.tsx`),
        ),
        graph: expect.objectContaining({ files: expect.any(Array) }),
      })
      expect(codeExtractSpy.mock.calls).toEqual([
        [
          resolve('src', 'App.tsx'),
          'source',
          '@devup-ui/react',
          expect.stringMatching(/^\.\//),
          false,
          false,
          true,
          expect.anything(),
        ],
      ])

      // A failure is reported, and the transform reports it again
      codeExtractSpy.mockImplementation(() => {
        throw new Error('boom')
      })
      using warn = spyOn(console, 'warn').mockReturnValue(undefined)
      expect(() =>
        onBeforeBuild.mock.calls[0][0]({ environments: {} }),
      ).not.toThrow()
      expect(warn).toHaveBeenCalledWith(
        '[devup-ui] Rsbuild stylesheet warm-up failed: boom. A stylesheet Rsbuild builds before every file it holds is extracted can miss their styles until another pass rebuilds it.',
      )
    })

    it('releases every output the warm-up extracts', async () => {
      // Given
      const { onBeforeBuild } = await setup({ atomHoist: 0 })
      computeReachableFilesSpy.mockReturnValue([
        resolve('src', 'A.tsx'),
        resolve('src', 'B.tsx'),
      ])
      const outputs = [createCodeExtractResult(), createCodeExtractResult()]
      codeExtractSpy
        .mockReturnValueOnce(outputs[0])
        .mockReturnValueOnce(outputs[1])
      // When
      onBeforeBuild.mock.calls[0][0]({ environments: {} })
      // Then
      for (const output of outputs) expect(output.free).toHaveBeenCalledTimes(1)
    })

    it('releases the output of a transform after reading it', async () => {
      // Given
      const { transform } = await setup({ singleCss: true })
      const output = createCodeExtractResult({
        code: 'extracted',
        map: '{"mappings":""}',
        cssFile: undefined,
        updatedBaseStyle: true,
        dependencies: ['/src/tokens.ts'],
      })
      codeExtractSpy.mockReturnValueOnce(output)
      const addDependency = mock()
      // When
      const result = await transform.mock.calls[1][1]({
        addMissingDependency: mock(),
        environment: { name: 'web' },
        code: 'source',
        resourcePath: resolve('src', 'App.tsx'),
        addDependency,
      })
      // Then
      expect(output[Symbol.dispose]).toHaveBeenCalledTimes(1)
      expect(result).toEqual({ code: 'extracted', map: '{"mappings":""}' })
      expect(addDependency).toHaveBeenCalledWith('/src/tokens.ts')
      expect(writeFileSpy).toHaveBeenCalledWith(
        resolve('df', 'devup-ui', 'devup-ui.css'),
        'before',
        'utf-8',
      )
    })

    it('extracts under posix names in atom mode', async () => {
      const { onBeforeBuild } = await setup({ atomHoist: 2 })
      codeExtractSpy.mockClear()
      onBeforeBuild.mock.calls[0][0]({ environments: {} })
      expect(codeExtractSpy.mock.calls[0]![0]).toBe(
        resolve('src', 'App.tsx').replaceAll('\\', '/'),
      )
    })

    it.each([
      [2, resolve('src', 'Gone.tsx').replaceAll('\\', '/')],
      [0, resolve('src', 'Gone.tsx')],
    ])(
      'forgets deleted sources at watchRun with atomHoist=%s',
      async (atomHoist, name) => {
        // Given: a watch revision that deleted a source
        using removeFile = spyOn(wasm, 'removeFile').mockReturnValue(true)
        const { compiler, taps } = await setup({ atomHoist })
        assert(taps.watchRun)
        taps.watchRun()
        expect(removeFile).not.toHaveBeenCalled()
        Object.assign(compiler, {
          removedFiles: new Set([resolve('src', 'Gone.tsx')]),
        })
        // When
        taps.watchRun()
        // Then: the engine forgets it under the name the transform used
        expect(removeFile.mock.calls).toEqual([[name]])
      },
    )

    it('reserves public compiler revisions without adding watch prewarm', async () => {
      const reserve = spyOn(wasm, 'reserveClassSlots').mockReturnValue(
        undefined,
      )
      try {
        const { taps } = await setup()
        codeExtractSpy.mockClear()
        expect(reserve).not.toHaveBeenCalled()
        assert(taps.watchRun && taps.invalid && taps.run)
        taps.watchRun()
        expect(reserve).toHaveBeenCalledTimes(1)
        expect(codeExtractSpy).not.toHaveBeenCalled()
        taps.invalid()
        taps.watchRun()
        expect(reserve).toHaveBeenCalledTimes(2)
        taps.run()
        expect(codeExtractSpy).not.toHaveBeenCalled()
        taps.run()
        expect(codeExtractSpy).not.toHaveBeenCalled()
      } finally {
        reserve.mockRestore()
      }
    })

    it('compiles once more, writing no file, when a stylesheet changed', async () => {
      const { compiler, compilation, taps, serve } = await setup()
      writeFileSyncSpy.mockClear()
      taps.start!(compilation)
      // the shared base is written first, as the CSS loaders read it from disk
      expect(writeFileSyncSpy).toHaveBeenCalledWith(
        resolve('df', 'devup-ui', 'devup-ui.css'),
        'before',
        'utf-8',
      )
      serve(resolve('df', 'devup-ui', 'devup-ui-1.css'))
      getCssSpy.mockReturnValue('after')
      taps.finishModules!()
      taps.processAssets!()
      expect(compilation.deleteAsset).toHaveBeenCalledWith('index.js')
      writeFileSyncSpy.mockClear()
      expect(taps.needAdditionalPass!()).toBe(true)
      expect(writeFileSyncSpy).toHaveBeenCalledWith(
        resolve('df', 'devup-ui', 'devup-ui-1.css'),
        'after',
        'utf-8',
      )
      expect(writeFileSyncSpy).toHaveBeenCalledWith(
        resolve('df', 'devup-ui', 'devup-ui.css'),
        'after',
        'utf-8',
      )

      // one more pass per run at most
      compilation.deleteAsset.mockClear()
      taps.processAssets!()
      expect(compilation.deleteAsset).not.toHaveBeenCalled()
      expect(taps.needAdditionalPass!()).toBe(false)
      taps.run!()
      expect(taps.needAdditionalPass!()).toBe(true)

      // Given: watch revisions cache the previously consumed stylesheet.
      compiler.watchMode = true
      const { watchRun, start } = taps
      assert(watchRun && start)
      const source = resolve('src', 'App.tsx')
      const perFile = resolve('df', 'devup-ui', 'devup-ui-1.css')
      const base = resolve('df', 'devup-ui', 'devup-ui.css')
      for (const css of ['watch-one', 'watch-two']) {
        // When: a new watchRun changes styles without serving the cached CSS again.
        watchRun()
        const original = new Set([source])
        compiler.modifiedFiles = original
        start(compilation)
        getCssSpy.mockImplementation((fileNum: number | null) =>
          fileNum === null ? 'watch-one' : css,
        )
        taps.finishModules?.()
        compilation.deleteAsset.mockClear()
        taps.processAssets?.()
        // Then: each edit invalidates stale CSS while preserving the modified source.
        expect(compilation.deleteAsset).toHaveBeenCalledWith('index.js')
        expect(taps.needAdditionalPass?.()).toBe(true)
        expect(compiler.modifiedFiles).not.toBe(original)
        expect(original).toEqual(new Set([source]))
        expect(compiler.modifiedFiles).toEqual(
          new Set([source, perFile, ...(css === 'watch-one' ? [base] : [])]),
        )
        compilation.deleteAsset.mockClear()
        start(compilation)
        taps.finishModules?.()
        taps.processAssets?.()
        expect(compilation.deleteAsset).not.toHaveBeenCalled()
        expect(taps.needAdditionalPass?.()).toBe(false)
      }
    })

    it('keeps the pass when every stylesheet is current', async () => {
      const { compilation, taps, serve } = await setup()
      existsSyncSpy.mockReturnValue(true)
      readFileSyncSpy.mockReturnValue('before')
      writeFileSyncSpy.mockClear()
      taps.start!(compilation)
      expect(writeFileSyncSpy).not.toHaveBeenCalled()
      serve(resolve('df', 'devup-ui', 'devup-ui-1.css'))
      taps.finishModules!()
      taps.processAssets!()
      expect(compilation.deleteAsset).not.toHaveBeenCalled()
      expect(taps.needAdditionalPass!()).toBe(false)
    })
  })
})
