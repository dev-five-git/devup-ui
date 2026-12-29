import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { StaticImportGraph } from '@devup-ui/plugin-utils'
import * as importGraphModule from '@devup-ui/plugin-utils'
import * as wasm from '@devup-ui/wasm'
import * as webpackPluginModule from '@devup-ui/webpack-plugin'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'

import * as coordinatorModule from '../coordinator'
import * as coordinatorPortModule from '../coordinator-port'
import cssLoader, {
  resetInit as resetCssInit,
  setWasmForTesting as setCssWasmForTesting,
} from '../css-loader'
import * as mdxModule from '../mdx'
import {
  DevupUI,
  reloadTurboSetupModuleForTesting,
  resetTurboSetupCacheForTesting,
  restoreSessionState,
  settleTurboSetupsForTesting,
} from '../plugin'
import * as singleRouteModule from '../single-route'
import {
  loadWasm,
  setWasmForTesting,
  setWebpackPluginForTesting,
} from '../wasm'

type CodeExtractResult = ReturnType<typeof wasm.codeExtract>
type NextWebpackConfig = Parameters<
  NonNullable<ReturnType<typeof DevupUI>['webpack']>
>[0]
type NextWebpackContext = Parameters<
  NonNullable<ReturnType<typeof DevupUI>['webpack']>
>[1]

function createWebpackConfig(): NextWebpackConfig {
  return { plugins: [] } as unknown as NextWebpackConfig
}

function createWebpackContext(
  overrides: Partial<NextWebpackContext> = {},
): NextWebpackContext {
  return { buildId: 'tmpBuildId', ...overrides } as NextWebpackContext
}

function setNodeEnv(value: string): void {
  process.env.NODE_ENV = value
}

function createCodeExtractResult(contents: string): CodeExtractResult {
  return {
    css: '',
    code: contents,
    cssFile: '',
    map: undefined,
    updatedBaseStyle: false,
    free: mock(),
    [Symbol.dispose]: mock(),
  } as unknown as CodeExtractResult
}

/** Read state an earlier release wrote, before state manifests */
function withoutManifest(
  read: (path: string) => string,
): (path: fs.PathOrFileDescriptor) => string {
  return (path) => {
    if (String(path).endsWith('stateManifest.json')) throw new Error('ENOENT')
    return read(String(path))
  }
}

function createSingleFileGraph(filename: string): StaticImportGraph {
  return {
    files: [filename],
    fileSet: new Set([filename]),
    staticImports: new Map([[filename, new Set<string>()]]),
    staticImporters: new Map([[filename, new Set<string>()]]),
    dynamicTargets: new Set(),
    dynamicImports: new Map([[filename, new Set<string>()]]),
    externalImports: new Map([[filename, new Set<string>()]]),
  }
}

/** The options each coordinator setup the plugin deferred resolved to. */
const coordinatorSetupSpy = mock((options: unknown) => options)

/**
 * Stand in for `startCoordinator`: run a deferred setup at once, so the test
 * reads what it did right after `DevupUI` returns.
 */
function fakeCoordinator(
  options: Parameters<typeof coordinatorModule.startCoordinator>[0],
): ReturnType<typeof coordinatorModule.startCoordinator> {
  let ready = Promise.resolve()
  if ('setup' in options) {
    try {
      coordinatorSetupSpy(options.setup())
    } catch (error) {
      ready = Promise.reject(error)
    }
  }
  return { close: mock() as () => void, ready }
}

let existsSyncSpy: ReturnType<typeof spyOn>
let mkdirSyncSpy: ReturnType<typeof spyOn>
let readFileSyncSpy: ReturnType<typeof spyOn>
let writeFileSyncSpy: ReturnType<typeof spyOn>
let unlinkSyncSpy: ReturnType<typeof spyOn>
let getDefaultThemeSpy: ReturnType<typeof spyOn>
let getThemeInterfaceSpy: ReturnType<typeof spyOn>
let setPrefixSpy: ReturnType<typeof spyOn>
let registerThemeSpy: ReturnType<typeof spyOn>
let getCssSpy: ReturnType<typeof spyOn>
let importSheetSpy: ReturnType<typeof spyOn>
let importClassMapSpy: ReturnType<typeof spyOn>
let importFileMapSpy: ReturnType<typeof spyOn>
let exportSheetSpy: ReturnType<typeof spyOn>
let exportClassMapSpy: ReturnType<typeof spyOn>
let exportFileMapSpy: ReturnType<typeof spyOn>
let codeExtractSpy: ReturnType<typeof spyOn>
let codeExtractWithoutSourceMapSpy: ReturnType<typeof spyOn>
let extractBatchSpy: ReturnType<typeof spyOn>
let devupUIWebpackPluginSpy: ReturnType<typeof spyOn>
let startCoordinatorSpy: ReturnType<typeof spyOn>
let readJsxImportSourceSpy: ReturnType<typeof spyOn>

let originalEnv: NodeJS.ProcessEnv
let originalEnvValues: NodeJS.ProcessEnv
let originalFetch: typeof global.fetch
let originalDebugPort: number

beforeEach(() => {
  resetTurboSetupCacheForTesting()
  existsSyncSpy = spyOn(fs, 'existsSync').mockReturnValue(false)
  mkdirSyncSpy = spyOn(fs, 'mkdirSync').mockReturnValue(undefined)
  readFileSyncSpy = spyOn(fs, 'readFileSync').mockReturnValue('{}')
  writeFileSyncSpy = spyOn(fs, 'writeFileSync').mockReturnValue(undefined)
  unlinkSyncSpy = spyOn(fs, 'unlinkSync').mockReturnValue(undefined)
  getDefaultThemeSpy = spyOn(wasm, 'getDefaultTheme').mockReturnValue(undefined)
  getThemeInterfaceSpy = spyOn(wasm, 'getThemeInterface').mockReturnValue('')
  setPrefixSpy = spyOn(wasm, 'setPrefix').mockReturnValue(undefined)
  registerThemeSpy = spyOn(wasm, 'registerTheme').mockReturnValue(undefined)
  getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('')
  importSheetSpy = spyOn(wasm, 'importSheet').mockReturnValue(undefined)
  importClassMapSpy = spyOn(wasm, 'importClassMap').mockReturnValue(undefined)
  importFileMapSpy = spyOn(wasm, 'importFileMap').mockReturnValue(undefined)
  exportSheetSpy = spyOn(wasm, 'exportSheet').mockReturnValue(
    JSON.stringify({
      css: {},
      font_faces: {},
      global_css_files: [],
      imports: {},
      keyframes: {},
      properties: {},
    }),
  )
  exportClassMapSpy = spyOn(wasm, 'exportClassMap').mockReturnValue(
    JSON.stringify({}),
  )
  exportFileMapSpy = spyOn(wasm, 'exportFileMap').mockReturnValue(
    JSON.stringify({}),
  )
  codeExtractSpy = spyOn(wasm, 'codeExtract').mockImplementation(
    (_path: string, contents: string) => createCodeExtractResult(contents),
  )
  codeExtractWithoutSourceMapSpy = spyOn(
    wasm,
    'codeExtractWithoutSourceMap',
  ).mockImplementation((_path: string, contents: string) =>
    createCodeExtractResult(contents),
  )
  // The engine extracts a batch in Rust: run its sources through the spies
  // above, so a test sees each prewarmed source as the loader extracts it
  extractBatchSpy = spyOn(wasm, 'extractBatch').mockImplementation(
    (
      rows: [string, string, string][],
      pkg: string,
      singleCss: boolean,
      importMainCssInCode: boolean,
      importMainCssInCss: boolean,
      aliases: unknown,
      sourceMap: boolean,
    ) =>
      rows.map(([filename, code, cssDir]) => {
        try {
          return (
            sourceMap ? wasm.codeExtract : wasm.codeExtractWithoutSourceMap
          )(
            filename,
            code,
            pkg,
            cssDir,
            singleCss,
            importMainCssInCode,
            importMainCssInCss,
            aliases,
          )
        } catch (error) {
          return error
        }
      }),
  )
  devupUIWebpackPluginSpy = spyOn(
    webpackPluginModule,
    'DevupUIWebpackPlugin',
  ).mockImplementation(mock() as never)
  coordinatorSetupSpy.mockClear()
  startCoordinatorSpy = spyOn(
    coordinatorModule,
    'startCoordinator',
  ).mockImplementation(fakeCoordinator)
  readJsxImportSourceSpy = spyOn(
    importGraphModule,
    'readJsxImportSource',
  ).mockReturnValue(undefined)
  setWasmForTesting(wasm)
  setCssWasmForTesting(wasm)
  setWebpackPluginForTesting(webpackPluginModule)

  originalEnv = process.env
  originalEnvValues = { ...originalEnv }
  originalFetch = global.fetch
  originalDebugPort = process.debugPort
  global.fetch = mock(() => Promise.resolve({} as Response))
})

afterEach(() => {
  coordinatorModule.resetCoordinator()
  resetTurboSetupCacheForTesting()
  setWasmForTesting(undefined)
  setCssWasmForTesting(undefined)
  setWebpackPluginForTesting(undefined)
  for (const key of Object.keys(originalEnv)) {
    if (!Object.hasOwn(originalEnvValues, key)) delete originalEnv[key]
  }
  Object.assign(originalEnv, originalEnvValues)
  process.env = originalEnv
  global.fetch = originalFetch
  process.debugPort = originalDebugPort
  readJsxImportSourceSpy.mockRestore()
  existsSyncSpy.mockRestore()
  mkdirSyncSpy.mockRestore()
  readFileSyncSpy.mockRestore()
  writeFileSyncSpy.mockRestore()
  unlinkSyncSpy.mockRestore()
  getDefaultThemeSpy.mockRestore()
  getThemeInterfaceSpy.mockRestore()
  setPrefixSpy.mockRestore()
  registerThemeSpy.mockRestore()
  getCssSpy.mockRestore()
  importSheetSpy.mockRestore()
  importClassMapSpy.mockRestore()
  importFileMapSpy.mockRestore()
  exportSheetSpy.mockRestore()
  exportClassMapSpy.mockRestore()
  exportFileMapSpy.mockRestore()
  codeExtractSpy.mockRestore()
  codeExtractWithoutSourceMapSpy.mockRestore()
  extractBatchSpy.mockRestore()
  devupUIWebpackPluginSpy.mockRestore()
  startCoordinatorSpy.mockRestore()
})

describe('DevupUINextPlugin', () => {
  it.each(['1', 'auto', undefined])(
    'rejects typos at creation before setup in mode %s',
    (mode) => {
      if (mode === undefined) delete process.env.TURBOPACK
      else process.env.TURBOPACK = mode
      expect(() =>
        Reflect.apply(DevupUI, undefined, [
          {},
          { shorthands: { bgx: ['backgroundColour'] } },
        ]),
      ).toThrow(importGraphModule.ShorthandConfigError)
      expect(writeFileSyncSpy).not.toHaveBeenCalled()
      expect(startCoordinatorSpy).not.toHaveBeenCalled()
      expect(devupUIWebpackPluginSpy).not.toHaveBeenCalled()
    },
  )

  it('registers canonical targets when a Turbopack plugin is created', () => {
    process.env.TURBOPACK = '1'
    const registration = spyOn(wasm, 'registerShorthands').mockReturnValue(
      undefined,
    )
    try {
      DevupUI({}, { shorthands: { bgx: ['backgroundColor', 'py', '--Gap'] } })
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

  it('reads StyleX under the styleResolution a Turbopack plugin is given', () => {
    process.env.TURBOPACK = '1'
    const resolution = spyOn(wasm, 'setStylexStyleResolution')
    try {
      DevupUI({}, { stylex: { styleResolution: 'legacy-expand-shorthands' } })
      expect(resolution.mock.calls).toEqual([['legacy-expand-shorthands']])
    } finally {
      resolution.mockRestore()
      wasm.setStylexStyleResolution(null)
    }
  })

  it.each(['1', undefined])(
    'rejects an unknown styleResolution before setup in mode %s',
    (mode) => {
      if (mode === undefined) delete process.env.TURBOPACK
      else process.env.TURBOPACK = mode
      expect(() =>
        Reflect.apply(DevupUI, undefined, [
          {},
          { stylex: { styleResolution: 'last-wins' } },
        ]),
      ).toThrow(importGraphModule.StylexConfigError)
      expect(startCoordinatorSpy).not.toHaveBeenCalled()
      expect(devupUIWebpackPluginSpy).not.toHaveBeenCalled()
    },
  )

  it('rejects a typo before reading an available production handoff', () => {
    process.env.TURBOPACK = '1'
    setNodeEnv('production')
    DevupUI({}, { shorthands: { bgx: ['backgroundColor'] } })
    reloadTurboSetupModuleForTesting()
    readFileSyncSpy.mockClear()
    const shorthands = { bgx: ['backgroundColour'] }
    Object.defineProperty(shorthands, 'toJSON', {
      value: () => ({ bgx: ['background-color'] }),
    })

    expect(() =>
      Reflect.apply(DevupUI, undefined, [{}, { shorthands }]),
    ).toThrow(importGraphModule.ShorthandConfigError)
    expect(readFileSyncSpy).not.toHaveBeenCalled()
    expect(startCoordinatorSpy).toHaveBeenCalledTimes(1)
  })

  it('prewarms and serves actual default Turbo extraction through native state', () => {
    // The child starts inside the fixture, as Next does, instead of changing
    // its directory after the plugin modules have loaded.
    const root = fs.mkdtempSync(join(tmpdir(), 'devup-next-native-'))
    const child = spawnSync(
      process.execPath,
      [
        '-e',
        `
      import assert from 'node:assert/strict';
      import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
      import { join } from 'node:path';
      import { DevupUI } from ${JSON.stringify(new URL('../plugin.ts', import.meta.url).href)};
      import loader from ${JSON.stringify(new URL('../loader.ts', import.meta.url).href)};
      import { loadWasm, withModuleResolver } from ${JSON.stringify(new URL('../wasm.ts', import.meta.url).href)};
      import { flushCoordinatorWrites, resetCoordinator } from ${JSON.stringify(new URL('../coordinator.ts', import.meta.url).href)};
      import { loadCompiler } from ${JSON.stringify(new URL('../../../plugin-utils/src/index.ts', import.meta.url).href)};
      const native = loadCompiler('native'), wasm = loadCompiler('wasm');
      const primedWasm = loadWasm('wasm'); // Resolve the old loader dependency at its installed location.
      const root = ${JSON.stringify(root)};
      assert.equal(realpathSync.native(process.cwd()), realpathSync.native(root));
      try {
        mkdirSync(join(root, 'src/app'), { recursive: true });
        writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { jsx: 'react-jsx' }, include: ['src'] }));
        writeFileSync(join(root, 'src/tokens.ts'), "export const tone = 'teal';");
        const source = "import {Box} from '@devup-ui/react'; import {tone} from '../tokens'; export default function Page(){return <Box color={tone}/>;}";
        const resourcePath = join(root, 'src/app/page.tsx');
        writeFileSync(resourcePath, source);
        native.resetStateForTesting(); wasm.resetStateForTesting();
        withModuleResolver(primedWasm); // Match normal fixed-cwd supplier resolution after fixture setup.
        const before = { native: native.getCss(null, false), wasm: wasm.getCss(null, false) };
        const config = DevupUI({}, { singleCss: true, debug: false });
        const options = config.turbopack.rules['*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'].loaders[0].options;
        const code = await new Promise((resolve, reject) => loader.call({
          resourcePath, getOptions: () => options, addDependency() {},
          async: () => (error, code) => error ? reject(error) : resolve(code),
        }, Buffer.from(source)));
        const after = { native: native.getCss(null, false), wasm: wasm.getCss(null, false) };
        console.info(JSON.stringify({ observed: 'next-default-native', before, after, code }));
        assert.equal(typeof code, 'string'); assert(!code.includes('<Box'));
        assert(!before.native.includes('color:teal'));
        assert(after.native.includes('color:teal'));
        assert.equal(after.wasm, before.wasm);
      } finally {
        await flushCoordinatorWrites(); resetCoordinator();
        native.resetStateForTesting(); wasm.resetStateForTesting();
      }
    `,
      ],
      {
        cwd: root,
        encoding: 'utf8',
        timeout: 12000,
        env: { ...process.env, NODE_ENV: 'production', TURBOPACK: '1' },
        windowsHide: true,
      },
    )
    fs.rmSync(root, { recursive: true, force: true })
    console.info(child.stdout)
    expect(child.error).toBeUndefined()
    expect(child.signal).toBeNull()
    expect(child.status, child.stderr).toBe(0)
  }, 15000)

  it('calls a successful CSS callback once when that callback throws', () => {
    resetCssInit()
    const failure = new Error('consumer callback failure', {
      cause: new Error('consumer cause'),
    })
    let callbacks = 0
    const context = {
      resourcePath: 'df/devup-ui/devup-ui.css',
      getOptions: () => ({
        watch: false,
        defaultFileMap: {},
        defaultClassMap: {},
        defaultSheet: {},
      }),
      callback() {
        callbacks++
        throw failure
      },
    }
    expect(() =>
      Reflect.apply(cssLoader, context, [Buffer.from('ready')]),
    ).toThrow(failure)
    expect(callbacks).toBe(1)
    resetCssInit()
  })

  it('retains original CSS compiler failure and cause in one callback', () => {
    resetCssInit()
    const cause = new Error('compiler cause')
    const failure = new Error('compiler failure', { cause })
    getCssSpy.mockImplementation(() => {
      throw failure
    })
    const received: (Error | null)[] = []
    Reflect.apply(
      cssLoader,
      {
        resourcePath: 'df/devup-ui/devup-ui.css',
        getOptions: () => ({
          watch: true,
          sheetFile: 'sheet',
          classMapFile: 'classes',
          fileMapFile: 'files',
          themeFile: 'theme',
        }),
        callback(error: Error | null) {
          received.push(error)
        },
      },
      [Buffer.from('ready')],
    )
    expect(received).toEqual([failure])
    expect(received[0]?.cause).toBe(cause)
    resetCssInit()
  })

  it('caches each selected physical compiler and rejects invalid engines', () => {
    setWasmForTesting(undefined)
    const native = importGraphModule.loadCompiler('native')
    const explicitWasm = importGraphModule.loadCompiler('wasm')
    expect(loadWasm()).toBe(native)
    expect(loadWasm('native')).toBe(native)
    expect(loadWasm('wasm')).toBe(explicitWasm)
    expect(loadWasm('wasm')).toBe(explicitWasm)
    expect(native).not.toBe(explicitWasm)
    expect(() => Reflect.apply(loadWasm, undefined, ['other'])).toThrow(
      importGraphModule.InvalidEngineError,
    )
    expect(() => Reflect.apply(loadWasm, undefined, [null])).toThrow(
      importGraphModule.InvalidEngineError,
    )
  })

  describe('webpack', () => {
    it.each(['native', 'wasm'] as const)(
      'retains %s in a deferred Webpack callback',
      (engine) => {
        delete process.env.TURBOPACK
        const options = { engine }
        const config = DevupUI({}, options)
        options.engine = engine === 'native' ? 'wasm' : 'native'
        config.webpack?.(createWebpackConfig(), createWebpackContext())
        expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith(
          expect.objectContaining({ engine }),
        )
      },
    )

    it.each([
      ['omitted', {}],
      ['undefined', { atomHoist: undefined }],
      ['OFF', { atomHoist: 0 }],
      ['ON', { atomHoist: 2 }],
      ['custom', { atomHoist: 3 }],
    ])(
      'default regressions: delegates %s atom policy to webpack',
      (_label, options) => {
        // Given: the webpack path, whose constructor owns the resolved default.
        delete process.env.TURBOPACK
        const ret = DevupUI({}, { ...options, singleCss: true })
        // When: Next configures its webpack compilation.
        ret.webpack?.(createWebpackConfig(), createWebpackContext())
        // Then: explicit zero/thresholds and singleCss reach the real adapter seam.
        expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
          ...options,
          engine: 'native',
          singleCss: true,
          cssDir: resolve('.next/cache', 'devup-ui'),
          productionPrewarmFiles: [],
          routeShells: true,
        })
      },
    )

    it.each([
      ['a one-route production build', {}, {}, { singleCss: true }],
      [
        'an explicit per-file request',
        { singleCss: false },
        {},
        { singleCss: false },
      ],
      ['a dev build', {}, { dev: true }, {}],
    ])(
      'gives one stylesheet to %s only',
      (_name, options, context, expected) => {
        // Given an app the graph sees serving one route
        delete process.env.TURBOPACK
        const singleRoute = spyOn(
          singleRouteModule,
          'isSingleRouteApp',
        ).mockReturnValue(true)
        try {
          // When Next configures its compilers
          const ret = DevupUI({}, options)
          ret.webpack!(createWebpackConfig(), createWebpackContext(context))
          ret.webpack!(createWebpackConfig(), createWebpackContext(context))
          // Then every compiler of the build gets the same layout
          for (const [received] of devupUIWebpackPluginSpy.mock.calls)
            expect((received as { singleCss?: boolean }).singleCss).toBe(
              (expected as { singleCss?: boolean }).singleCss,
            )
        } finally {
          singleRoute.mockRestore()
        }
      },
    )

    it('should apply webpack plugin', async () => {
      const ret = DevupUI({})

      ret.webpack!(createWebpackConfig(), createWebpackContext())

      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
        cssDir: resolve('.next/cache', 'devup-ui'),
        engine: 'native',
        productionPrewarmFiles: [],
        routeShells: true,
      })
    })

    it('hands licenseBanner to the webpack plugin', () => {
      DevupUI({}, { licenseBanner: false }).webpack!(
        createWebpackConfig(),
        createWebpackContext(),
      )
      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith(
        expect.objectContaining({ licenseBanner: false }),
      )
    })

    it('reads routes from the project root when it holds app or pages', () => {
      // Given: a Next app with `app/` at the root and no `src/`.
      existsSyncSpy.mockImplementation(
        (path: fs.PathLike) => String(path) === resolve('app'),
      )
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(createSingleFileGraph(resolve('app/page.tsx')))
      try {
        // When
        DevupUI({}).webpack!(createWebpackConfig(), createWebpackContext())
        // Then
        expect(graphSpy).toHaveBeenCalledWith(
          process.cwd(),
          resolve('tsconfig.json'),
        )
      } finally {
        graphSpy.mockRestore()
      }
    })

    it('reads routes and places the CSS under the Next project directory', () => {
      // Given: `next build apps/web` started from the workspace root.
      const dir = resolve('apps', 'web')
      existsSyncSpy.mockImplementation(
        (path: fs.PathLike) => String(path) === join(dir, 'app'),
      )
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(createSingleFileGraph(join(dir, 'app', 'page.tsx')))
      try {
        // When
        DevupUI({}).webpack!(
          createWebpackConfig(),
          createWebpackContext({ dir }),
        )
        // Then
        expect(graphSpy).toHaveBeenCalledWith(dir, join(dir, 'tsconfig.json'))
        expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            cssDir: join(dir, '.next', 'cache', 'devup-ui'),
          }),
        )
      } finally {
        graphSpy.mockRestore()
      }
    })

    it('places the dev CSS under the Next project directory', () => {
      const dir = resolve('apps', 'web')
      DevupUI({}).webpack!(
        createWebpackConfig(),
        createWebpackContext({ dev: true, dir }),
      )
      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
        cssDir: join(dir, 'df', 'devup-ui_tmpBuildId'),
        engine: 'native',
        watch: true,
      })
    })

    it('should apply webpack plugin with dev', async () => {
      const ret = DevupUI({})

      ret.webpack!(createWebpackConfig(), createWebpackContext({ dev: true }))

      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
        cssDir: resolve('df', 'devup-ui_tmpBuildId'),
        engine: 'native',
        watch: true,
      })
    })

    it('should apply webpack plugin with config', async () => {
      const ret = DevupUI(
        {},
        {
          package: 'new-package',
        },
      )

      ret.webpack!(createWebpackConfig(), createWebpackContext())

      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
        package: 'new-package',
        engine: 'native',
        cssDir: resolve('.next/cache', 'devup-ui'),
        productionPrewarmFiles: [],
        routeShells: true,
      })
    })

    it('should apply webpack plugin with webpack obj', async () => {
      const webpack = mock()
      const ret = DevupUI(
        {
          webpack,
        },
        {
          package: 'new-package',
        },
      )

      ret.webpack!(createWebpackConfig(), createWebpackContext())

      expect(devupUIWebpackPluginSpy).toHaveBeenCalledWith({
        package: 'new-package',
        engine: 'native',
        cssDir: resolve('.next/cache', 'devup-ui'),
        productionPrewarmFiles: [],
        routeShells: true,
      })
      expect(webpack).toHaveBeenCalled()
    })
  })
  describe('turbo', () => {
    function mockExistingTheme() {
      // Claim only these fixture paths. Reporting that app/ or pages/ exists
      // makes the import graph scan the entire checkout on every setup.
      const existing = new Set([
        resolve('devup.json'),
        resolve('df'),
        resolve('df/devup-ui'),
        resolve('df/.gitignore'),
      ])
      existsSyncSpy.mockImplementation((path: fs.PathLike) =>
        existing.has(resolve(String(path))),
      )
    }

    it.each([
      ['production', 'production', {}, true],
      [
        'an explicit per-file request',
        'production',
        { singleCss: false },
        false,
      ],
      ['dev', 'development', {}, false],
    ])(
      'gives a one-route app one stylesheet in %s only',
      (_name, env, options, expected) => {
        // Given an app the graph sees serving one route
        setNodeEnv(env)
        process.env.TURBOPACK = '1'
        const filename = resolve('src/app/page.tsx')
        const graphSpy = spyOn(
          importGraphModule,
          'buildStaticImportGraph',
        ).mockReturnValue(createSingleFileGraph(filename))
        const singleRoute = spyOn(
          singleRouteModule,
          'isSingleRouteApp',
        ).mockReturnValue(true)
        try {
          // When
          DevupUI({}, options)
          // Then the coordinator extracts into the layout chosen
          expect(coordinatorSetupSpy).toHaveBeenCalledWith(
            expect.objectContaining({ singleCss: expected }),
          )
        } finally {
          singleRoute.mockRestore()
          graphSpy.mockRestore()
        }
      },
    )

    it('reuses production setup across Next config module reloads', () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_PROFILE = '1'
      getDefaultThemeSpy.mockReturnValue('dark')
      const filename = resolve('src/app/page.tsx')
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(createSingleFileGraph(filename))
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      const profileSpy = spyOn(console, 'info').mockImplementation(() => {})
      const normalizeSpy = spyOn(importGraphModule, 'normalizeShorthands')
      const handoffFile = join('df', 'setup.bin')
      let handoff: Parameters<typeof fs.writeFileSync>[1] | undefined
      writeFileSyncSpy.mockImplementation((path, data) => {
        if (String(path) === handoffFile) handoff = data
      })
      readFileSyncSpy.mockImplementation((path) => {
        if (String(path) === handoffFile && handoff !== undefined) {
          return handoff as never
        }
        return '{}' as never
      })
      unlinkSyncSpy.mockImplementation((path) => {
        if (String(path) === handoffFile) throw new Error('cleanup failed')
      })

      try {
        const first = DevupUI(
          {},
          { singleCss: true, shorthands: { bgx: ['backgroundColor'] } },
        )
        reloadTurboSetupModuleForTesting()
        const second = DevupUI(
          { env: { EXISTING: 'value' } },
          { singleCss: true, shorthands: { bgx: ['background-color'] } },
        )

        expect(second.turbopack?.rules).toEqual(first.turbopack?.rules)
        expect(second.env).toEqual({
          DEVUP_UI_DEFAULT_THEME: 'dark',
          EXISTING: 'value',
        })
        expect(graphSpy).toHaveBeenCalledTimes(1)
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(1)
        expect(startCoordinatorSpy).toHaveBeenCalledTimes(1)
        expect(normalizeSpy).toHaveBeenCalledTimes(2)
        expect(unlinkSyncSpy).toHaveBeenCalledWith(handoffFile)
        expect(profileSpy).toHaveBeenCalledWith(
          expect.stringContaining('"cacheHit":true'),
        )
      } finally {
        normalizeSpy.mockRestore()
        profileSpy.mockRestore()
        compiledSpy.mockRestore()
        graphSpy.mockRestore()
      }
    })
    it.each([true, false])(
      'availability: reuses production setup and warns once across config reloads (singleCss %s)',
      (singleCss) => {
        setNodeEnv('production')
        process.env.TURBOPACK = '1'
        process.env.DEVUP_UI_PROFILE = '1'
        getDefaultThemeSpy.mockReturnValue('dark')
        const filename = resolve('src/app/page.tsx')
        const graphSpy = spyOn(
          importGraphModule,
          'buildStaticImportGraph',
        ).mockReturnValue(createSingleFileGraph(filename))
        const compiledSpy = spyOn(
          importGraphModule,
          'computeCompiledFiles',
        ).mockReturnValue(['src/app/page.tsx'])
        const profileSpy = spyOn(console, 'info').mockImplementation(() => {})
        const warningSpy = spyOn(console, 'warn').mockImplementation(() => {})
        const handoffFile = join('df', 'setup.bin')
        let handoff: Parameters<typeof fs.writeFileSync>[1] | undefined
        writeFileSyncSpy.mockImplementation((path, data) => {
          if (String(path) === handoffFile) handoff = data
        })
        readFileSyncSpy.mockImplementation((path) => {
          if (String(path) === handoffFile && handoff !== undefined) {
            return handoff as never
          }
          return '{}' as never
        })
        unlinkSyncSpy.mockImplementation((path) => {
          if (String(path) === handoffFile) throw new Error('cleanup failed')
        })

        try {
          const first = DevupUI({}, { singleCss, atomHoist: 2 })
          reloadTurboSetupModuleForTesting()
          const second = DevupUI(
            { env: { EXISTING: 'value' } },
            { singleCss, atomHoist: 2 },
          )

          expect(second.turbopack?.rules).toEqual(first.turbopack?.rules)
          expect(second.env).toEqual({
            DEVUP_UI_DEFAULT_THEME: 'dark',
            EXISTING: 'value',
          })
          expect(graphSpy).toHaveBeenCalledTimes(1)
          expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(1)
          expect(startCoordinatorSpy).toHaveBeenCalledTimes(1)
          expect(warningSpy).toHaveBeenCalledTimes(singleCss ? 0 : 1)
          expect(unlinkSyncSpy).toHaveBeenCalledWith(handoffFile)
          expect(profileSpy).toHaveBeenCalledWith(
            expect.stringContaining('"cacheHit":true'),
          )
        } finally {
          warningSpy.mockRestore()
          profileSpy.mockRestore()
          compiledSpy.mockRestore()
          graphSpy.mockRestore()
        }
      },
    )

    it('falls back when a production setup handoff is not reusable', () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'
      const filename = resolve('src/app/page.tsx')
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(createSingleFileGraph(filename))
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      const handoffFile = join('df', 'setup.bin')
      let failHandoffWrite = false
      let handoff: Parameters<typeof fs.writeFileSync>[1] | undefined
      writeFileSyncSpy.mockImplementation((path, data) => {
        if (String(path) !== handoffFile) return
        if (failHandoffWrite) throw new Error('write failed')
        handoff = data
      })
      readFileSyncSpy.mockImplementation((path) => {
        if (String(path) === handoffFile && handoff !== undefined) {
          return handoff as never
        }
        return '{}' as never
      })

      try {
        DevupUI({})
        // The same module instance must not consume its own handoff.
        DevupUI({})
        reloadTurboSetupModuleForTesting()
        handoff = Buffer.from('invalid handoff')
        failHandoffWrite = true

        // A corrupt read and a failed replacement write both fall back to the
        // complete setup without leaking a token into another config load.
        expect(() => DevupUI({})).not.toThrow()
        expect(graphSpy).toHaveBeenCalledTimes(3)
        expect(process.env.DEVUP_UI_TURBO_SETUP_TOKEN).toBeUndefined()
      } finally {
        compiledSpy.mockRestore()
        graphSpy.mockRestore()
      }
    })

    it('compiles every source extension the import graph lists under Turbopack', () => {
      process.env.TURBOPACK = '1'
      const rules = Object.keys(DevupUI({}).turbopack?.rules ?? {})
      const glob = rules.find((rule) => rule.startsWith('*.{'))
      expect(glob?.slice(3, -1).split(',').sort()).toEqual(
        importGraphModule.SOURCE_EXTENSIONS.map((extension) =>
          extension.slice(1),
        ).sort(),
      )
    })

    it('should apply turbo config', async () => {
      process.env.TURBOPACK = '1'
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      const ret = DevupUI({})

      expect(ret).toEqual({
        turbopack: {
          rules: {
            './df/devup-ui/*.css': [
              {
                loader: '@devup-ui/next-plugin/css-loader',
                options: {
                  coordinatorPortFile: join('df', 'coordinator.port'),
                  themeFiles: ['devup.json'],
                  watch: false,
                  stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                },
              },
            ],
            '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}': {
              loaders: [
                {
                  loader: '@devup-ui/next-plugin/loader',
                  options: {
                    coordinatorPortFile: join('df', 'coordinator.port'),
                    themeFiles: ['devup.json'],
                    stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                  },
                },
              ],
              condition: {
                not: {
                  path: new RegExp(
                    '(?:^|[\\/\\\\])node_modules[\\/\\\\](?!.*[\\/\\\\]node_modules[\\/\\\\])(?!(?:@devup-ui|@devup-editor)(?:[\\/\\\\]|$))',
                  ),
                },
              },
            },
          },
        },
      })
    })
    it('should apply turbo config with create df', async () => {
      process.env.TURBOPACK = '1'
      existsSyncSpy.mockReturnValue(false)
      mkdirSyncSpy.mockReturnValue('')
      writeFileSyncSpy.mockReturnValue(undefined)
      const ret = DevupUI({})

      expect(ret).toEqual({
        turbopack: {
          rules: {
            './df/devup-ui/*.css': [
              {
                loader: '@devup-ui/next-plugin/css-loader',
                options: {
                  coordinatorPortFile: join('df', 'coordinator.port'),
                  themeFiles: ['devup.json'],
                  watch: false,
                  stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                },
              },
            ],
            '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}': {
              condition: {
                not: {
                  path: new RegExp(
                    '(?:^|[\\/\\\\])node_modules[\\/\\\\](?!.*[\\/\\\\]node_modules[\\/\\\\])(?!(?:@devup-ui|@devup-editor)(?:[\\/\\\\]|$))',
                  ),
                },
              },
              loaders: [
                {
                  loader: '@devup-ui/next-plugin/loader',
                  options: {
                    coordinatorPortFile: join('df', 'coordinator.port'),
                    themeFiles: ['devup.json'],
                    stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                  },
                },
              ],
            },
          },
        },
      })
      expect(mkdirSyncSpy).toHaveBeenCalledWith('df', {
        recursive: true,
      })
      expect(writeFileSyncSpy).toHaveBeenCalledWith(
        join('df', '.gitignore'),
        '*',
      )
    })
    it('should apply turbo config with exists df and devup.json', async () => {
      process.env.TURBOPACK = '1'
      // Every file keeps the loader (see `turbo-skip.test.ts`)
      process.env.DEVUP_UI_TURBOPACK_SKIP = '0'
      mockExistingTheme()
      readFileSyncSpy.mockReturnValue(JSON.stringify({ theme: 'theme' }))
      mkdirSyncSpy.mockReturnValue('')
      writeFileSyncSpy.mockReturnValue(undefined)
      const ret = DevupUI({})

      expect(ret).toEqual({
        turbopack: {
          rules: {
            './df/devup-ui/*.css': [
              {
                loader: '@devup-ui/next-plugin/css-loader',
                options: {
                  coordinatorPortFile: join('df', 'coordinator.port'),
                  themeFiles: ['devup.json'],
                  watch: false,
                  stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                },
              },
            ],
            '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}': {
              condition: {
                not: {
                  path: new RegExp(
                    '(?:^|[\\/\\\\])node_modules[\\/\\\\](?!.*[\\/\\\\]node_modules[\\/\\\\])(?!(?:@devup-ui|@devup-editor)(?:[\\/\\\\]|$))',
                  ),
                },
              },
              loaders: [
                {
                  loader: '@devup-ui/next-plugin/loader',
                  options: {
                    coordinatorPortFile: join('df', 'coordinator.port'),
                    themeFiles: ['devup.json'],
                    stateKey: expect.stringMatching(/^[0-9a-f]{16}$/),
                  },
                },
              ],
            },
          },
        },
      })
      // mkdirSync is NOT called when existsSync returns true
      expect(mkdirSyncSpy).not.toHaveBeenCalled()
      // gitignore is also NOT written when it exists
      expect(writeFileSyncSpy).not.toHaveBeenCalledWith(
        join('df', '.gitignore'),
        '*',
      )
    })
    it('should start coordinator even in production mode', () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      const ret = DevupUI({})
      expect(ret).toEqual({
        turbopack: {
          rules: expect.any(Object),
        },
      })
      expect(coordinatorSetupSpy).toHaveBeenCalledWith({
        distDir: 'df',
        wasm: coordinatorModule.openCoordinatorCompiler('df', wasm),
        package: '@devup-ui/react',
        cssDir: resolve('df', 'devup-ui'),
        singleCss: false,
        sheetFile: join('df', 'sheet.json'),
        classMapFile: join('df', 'classMap.json'),
        fileMapFile: join('df', 'fileMap.json'),
        importAliases: {
          '@emotion/react': null,
          '@emotion/styled': 'styled',
          '@emotion/css': null,
          '@vanilla-extract/css': null,
          '@vanilla-extract/css-utils': null,
          'styled-components': 'styled',
        },
        coordinatorPortFile: join('df', 'coordinator.port'),
        canonicalMap: expect.any(Object),
        expectedBaseFiles: expect.any(Array),
        prewarmedFiles: expect.any(Array),
        prewarmedOutputs: expect.any(Map),
        sourceMap: false,
        watch: false,
        versionCss: false,
        persistInBackground: false,
      })
    })
    it('extracts vanilla-extract modules as written', () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'
      const filename = resolve('src/styles.css.ts')
      const source = `import { style } from '@vanilla-extract/css'
export const box = style({ color: 'red' })`
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(createSingleFileGraph(filename))
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/styles.css.ts'])
      readFileSyncSpy.mockImplementation((path: fs.PathOrFileDescriptor) =>
        String(path).endsWith('styles.css.ts') ? source : '{}',
      )

      try {
        DevupUI({})

        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledWith(
          'src/styles.css.ts',
          source,
          '@devup-ui/react',
          expect.any(String),
          false,
          false,
          true,
          expect.anything(),
        )
      } finally {
        graphSpy.mockRestore()
        compiledSpy.mockRestore()
      }
    })
    it('keeps source maps when Next production browser source maps are enabled', () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'

      DevupUI({ productionBrowserSourceMaps: true })

      expect(coordinatorSetupSpy).toHaveBeenCalledWith(
        expect.objectContaining({ sourceMap: true }),
      )
    })
    it('keeps configuring Turbopack when the import graph cannot be read', () => {
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_PROFILE = '1'
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockImplementation(() => {
        throw new Error('unreadable')
      })
      const profileSpy = spyOn(console, 'info').mockImplementation(() => {})
      const warnSpy = spyOn(console, 'warn').mockImplementation(() => {})
      try {
        expect(DevupUI({}).turbopack?.rules).toBeDefined()
        expect(profileSpy).toHaveBeenCalledWith(
          expect.stringContaining('"failed":true'),
        )
        expect(warnSpy).toHaveBeenCalledWith(
          '[devup-ui] Turbopack import graph failed: unreadable. Classes are not merged across files only one module imports, and the production stylesheet waits for extraction to go quiet instead of for every compiled file.',
        )
      } finally {
        profileSpy.mockRestore()
        warnSpy.mockRestore()
        graphSpy.mockRestore()
      }
    })
    it.each([
      [{}, false],
      [{ debug: true }, true],
    ])('sets debug class names from %j', (options, debug) => {
      process.env.TURBOPACK = '1'
      const setDebugSpy = spyOn(wasm, 'setDebug').mockReturnValue(undefined)
      try {
        DevupUI({}, options)
        expect(setDebugSpy).toHaveBeenCalledWith(debug)
      } finally {
        setDebugSpy.mockRestore()
      }
    })
    it('should create theme.d.ts file', async () => {
      process.env.TURBOPACK = '1'
      mockExistingTheme()
      getThemeInterfaceSpy.mockReturnValue('interface code')
      readFileSyncSpy.mockReturnValue(JSON.stringify({ theme: 'theme' }))
      mkdirSyncSpy.mockReturnValue('')
      writeFileSyncSpy.mockReturnValue(undefined)
      DevupUI({})
      expect(writeFileSyncSpy).toHaveBeenCalledWith(
        join('df', 'theme.d.ts'),
        'interface code',
      )
      // mkdirSync is NOT called when existsSync returns true
      expect(mkdirSyncSpy).not.toHaveBeenCalled()
    })
    it('should set DEVUP_UI_DEFAULT_THEME when getDefaultTheme returns a value', async () => {
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_DEFAULT_THEME = ''
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      getDefaultThemeSpy.mockReturnValue('dark')
      const config: any = {}
      const ret = DevupUI(config)

      expect(process.env.DEVUP_UI_DEFAULT_THEME).toBe('dark')
      expect(ret.env).toEqual({
        DEVUP_UI_DEFAULT_THEME: 'dark',
      })
      expect(config.env).toEqual({
        DEVUP_UI_DEFAULT_THEME: 'dark',
      })
    })
    it('should not set DEVUP_UI_DEFAULT_THEME when getDefaultTheme returns undefined', async () => {
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_DEFAULT_THEME = ''
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      getDefaultThemeSpy.mockReturnValue(undefined)
      const config: any = {}
      const ret = DevupUI(config)

      expect(process.env.DEVUP_UI_DEFAULT_THEME).toBe('')
      expect(ret.env).toBeUndefined()
      expect(config.env).toBeUndefined()
    })
    it('should set DEVUP_UI_DEFAULT_THEME and preserve existing env vars', async () => {
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_DEFAULT_THEME = ''
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      getDefaultThemeSpy.mockReturnValue('light')
      const config: any = {
        env: {
          CUSTOM_VAR: 'value',
        },
      }
      const ret = DevupUI(config)

      expect(process.env.DEVUP_UI_DEFAULT_THEME).toBe('light')
      expect(ret.env).toEqual({
        CUSTOM_VAR: 'value',
        DEVUP_UI_DEFAULT_THEME: 'light',
      })
      expect(config.env).toEqual({
        CUSTOM_VAR: 'value',
        DEVUP_UI_DEFAULT_THEME: 'light',
      })
    })
    it('should call setPrefix when prefix option is provided', async () => {
      process.env.TURBOPACK = '1'
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      DevupUI({}, { prefix: 'my-prefix' })
      expect(setPrefixSpy).toHaveBeenCalledWith('my-prefix')
    })
    it.each([
      [undefined, true],
      [true, true],
      [false, false],
    ] as const)(
      'sets the license banner from licenseBanner=%s under Turbopack',
      (licenseBanner, expected) => {
        process.env.TURBOPACK = '1'
        using setLicenseBanner = spyOn(
          wasm,
          'setLicenseBanner',
        ).mockReturnValue(undefined)
        existsSyncSpy
          .mockReturnValueOnce(true)
          .mockReturnValueOnce(true)
          .mockReturnValueOnce(true)
          .mockReturnValueOnce(false)
        DevupUI({}, { licenseBanner })
        expect(setLicenseBanner).toHaveBeenCalledWith(expected)
      },
    )
    it('numbers the files the scan finds, and survives a failing scan', () => {
      process.env.TURBOPACK = '1'
      const collectSpy = spyOn(importGraphModule, 'collectNumberedFiles')
      const mdxSpy = spyOn(
        mdxModule,
        'collectNumberedMdxFiles',
      ).mockReturnValue(['src/a.mdx'])
      const seedSpy = spyOn(wasm, 'seedFileMap').mockReturnValue(undefined)
      try {
        collectSpy.mockImplementation((options: any) => {
          expect(options.roots).toEqual(
            ['src', 'app', 'pages'].map((dir) => resolve(dir)),
          )
          expect(options.toId(resolve('src', 'a.tsx'))).toBe('src/a.tsx')
          options.onProjectMdxFiles([resolve('src/a.mdx')])
          return ['src/a.tsx', 'src/b.tsx']
        })
        DevupUI({}, { include: ['@acme/ui'] })
        // Compiled MDX is numbered with the sources, in path order.
        expect(seedSpy).toHaveBeenCalledWith([
          'src/a.mdx',
          'src/a.tsx',
          'src/b.tsx',
        ])
        expect(mdxSpy).toHaveBeenCalledWith(
          ['src', 'app', 'pages'].map((dir) => resolve(dir)),
          process.cwd(),
          expect.arrayContaining(['@devup-ui/react', '@stylexjs/stylex']),
          [resolve('src/a.mdx')],
        )
        expect(collectSpy.mock.calls[0][0]).toMatchObject({
          include: ['@acme/ui'],
        })
        // An older plugin-utils never calls onProjectMdxFiles.
        collectSpy.mockReturnValue(['src/a.tsx'])
        DevupUI({})
        expect(mdxSpy.mock.calls.at(-1)?.[3]).toBeUndefined()
        collectSpy.mockImplementation(() => {
          throw 'scan boom'
        })
        const warnSpy = spyOn(console, 'warn').mockImplementation(() => {})
        try {
          DevupUI({}, {})
          expect(warnSpy).toHaveBeenCalledWith(
            '[devup-ui] Turbopack file numbering failed: scan boom. Stylesheet file numbers follow the order Turbopack compiles files in, so they can differ between builds of the same source.',
          )
        } finally {
          warnSpy.mockRestore()
        }
      } finally {
        collectSpy.mockRestore()
        mdxSpy.mockRestore()
        seedSpy.mockRestore()
      }
    })
    it('reserves shared class slots in path order before next dev extracts', () => {
      process.env.TURBOPACK = '1'
      const reserve = mock()
      const reservationSpy = spyOn(
        importGraphModule,
        'createSharedSlotReservation',
      ).mockReturnValue({
        dependencies: [],
        packageManifests: [],
        invalidate: mock(),
        reserve,
      })
      try {
        // One-shot builds take their order from the sorted prewarm instead.
        DevupUI({})
        expect(reservationSpy).not.toHaveBeenCalled()

        setNodeEnv('development')
        DevupUI({}, { include: ['@acme/ui'], singleCss: true })
        // Into the app's own engine session, never the shared engine.
        expect(reservationSpy).toHaveBeenCalledWith(
          coordinatorModule.openCoordinatorCompiler('df', wasm),
        )
        const [discovery, options] = reserve.mock.calls[0] as Parameters<
          ReturnType<
            typeof importGraphModule.createSharedSlotReservation
          >['reserve']
        >
        expect(discovery).toMatchObject({
          roots: ['src', 'app', 'pages'].map((dir) => resolve(dir)),
          include: ['@acme/ui'],
          cwd: process.cwd(),
          tsconfigPath: resolve('tsconfig.json'),
          package: '@devup-ui/react',
        })
        // The coordinator's own filename and CSS directory for each file.
        expect(discovery.toId?.(resolve('src', 'a.tsx'))).toBe('src/a.tsx')
        expect(options).toMatchObject({
          singleCss: true,
          importMainCssInCode: false,
          importMainCssInCss: true,
        })
        expect(
          options.cssDir({
            filename: 'src/app/page.tsx',
            physicalPath: resolve('src', 'app', 'page.tsx'),
            code: '',
          }),
        ).toBe('./../../df/devup-ui')

        // A failing reservation leaves extraction in arrival order.
        reserve.mockImplementation(() => {
          throw new Error('reserve boom')
        })
        const warnSpy = spyOn(console, 'warn').mockImplementation(() => {})
        try {
          expect(() => DevupUI({})).not.toThrow()
          expect(warnSpy).toHaveBeenCalledWith(
            '[devup-ui] Turbopack shared class-slot reservation failed: reserve boom. Classes several files share take their names in the order `next dev` extracts them, so they can differ between dev sessions.',
          )
        } finally {
          warnSpy.mockRestore()
        }
      } finally {
        reservationSpy.mockRestore()
      }
    })
    describe('restoreSessionState', () => {
      const files = ['sheet.json', 'classMap.json', 'fileMap.json'] as const
      const engine = () => ({
        importSheet: mock(),
        importClassMap: mock(),
        importFileMap: mock(),
        removeFile: mock(() => true),
        resetBuildState: mock(),
      })

      it('imports nothing unless every file reads', () => {
        readFileSyncSpy.mockImplementation((path: string) => {
          if (path === 'fileMap.json') throw new Error('ENOENT')
          return '{}'
        })
        const restored = engine()
        restoreSessionState(restored, files)
        expect(restored.importSheet).not.toHaveBeenCalled()
        expect(restored.importClassMap).not.toHaveBeenCalled()
        expect(restored.importFileMap).not.toHaveBeenCalled()
      })

      it('imports nothing when one file is corrupt', () => {
        readFileSyncSpy.mockImplementation((path: string) =>
          path === 'classMap.json' ? '{"a":' : '{}',
        )
        const restored = engine()
        restoreSessionState(restored, files)
        expect(restored.importSheet).not.toHaveBeenCalled()
      })

      it('drops a state that does not import', () => {
        readFileSyncSpy.mockImplementation(
          withoutManifest((path) => JSON.stringify({ path })),
        )
        const restored = engine()
        restored.importClassMap.mockImplementation(() => {
          throw new Error('older release')
        })
        restoreSessionState(restored, files)
        expect(restored.importSheet).toHaveBeenCalledWith({
          path: 'sheet.json',
        })
        expect(restored.importFileMap).not.toHaveBeenCalled()
        expect(restored.resetBuildState).toHaveBeenCalledTimes(1)
      })

      it('drops files that are not one write', () => {
        // The default manifest `{}` vouches for no file
        const restored = engine()
        expect(restoreSessionState(restored, files)).toEqual([])
        expect(restored.importSheet).not.toHaveBeenCalled()
        expect(restored.resetBuildState).toHaveBeenCalledTimes(1)
      })

      it('forgets the restored files deleted since', () => {
        // Given: a state holding styles of files of which only one is left
        const state: Record<string, unknown> = {
          'sheet.json': {
            global_css_files: ['src/Global.tsx', 'src/Kept.tsx', 1],
          },
          'fileMap.json': { 'src/Gone.tsx': 0, 'src/Kept.tsx': 1 },
        }
        readFileSyncSpy.mockImplementation(
          withoutManifest((path) => JSON.stringify(state[path] ?? {})),
        )
        existsSyncSpy.mockImplementation(
          (path: fs.PathLike) => path === resolve('/app', 'src/Kept.tsx'),
        )
        const restored = engine()

        // Then: the engine forgets the others
        expect(restoreSessionState(restored, files, '/app')).toEqual([
          'src/Gone.tsx',
          'src/Global.tsx',
        ])
        expect(restored.removeFile.mock.calls).toEqual([
          ['src/Gone.tsx'],
          ['src/Global.tsx'],
        ])
      })

      it('finds no files in a state without any', () => {
        readFileSyncSpy.mockImplementation(withoutManifest(() => 'null'))
        const restored = engine()
        expect(restoreSessionState(restored, files)).toEqual([])
        expect(restored.importSheet).toHaveBeenCalledWith(null)
      })
    })
    describe('state of deleted files', () => {
      const restoredState = (path: string) =>
        path === join('df', 'fileMap.json') ? '{"src/Gone.tsx":0}' : '{}'

      it('writes the state without them on start', () => {
        // Given: a restored state holding a file deleted while no server ran
        process.env.TURBOPACK = '1'
        readFileSyncSpy.mockImplementation(withoutManifest(restoredState))
        using removeFile = spyOn(wasm, 'removeFile').mockReturnValue(true)
        using renameSync = spyOn(fs, 'renameSync').mockReturnValue(undefined)

        DevupUI({})

        // Then: the engine forgets it, and the state on disk follows at once
        expect(removeFile).toHaveBeenCalledWith('src/Gone.tsx')
        expect(renameSync.mock.calls.map(([, to]) => to)).toEqual([
          join('df', 'sheet.json'),
          join('df', 'classMap.json'),
          join('df', 'fileMap.json'),
          join('df', 'stateManifest.json'),
        ])
      })

      it('warns when that state cannot be written', () => {
        process.env.TURBOPACK = '1'
        readFileSyncSpy.mockImplementation(withoutManifest(restoredState))
        using _removeFile = spyOn(wasm, 'removeFile').mockReturnValue(true)
        using _renameSync = spyOn(fs, 'renameSync').mockImplementation(() => {
          throw new Error('disk full')
        })
        using _rmSync = spyOn(fs, 'rmSync').mockReturnValue(undefined)
        using warn = spyOn(console, 'warn').mockReturnValue(undefined)

        expect(() => DevupUI({})).not.toThrow()
        expect(warn).toHaveBeenCalledWith(
          '[devup-ui] Turbopack state write failed: disk full. The styles of deleted files are dropped from this session, and are dropped again on the next start.',
        )
      })
    })
    it('should import previous session state on restart', () => {
      process.env.TURBOPACK = '1'
      existsSyncSpy
        .mockReturnValueOnce(true) // distDir
        .mockReturnValueOnce(true) // cssDir
        .mockReturnValueOnce(true) // gitignoreFile
        .mockReturnValueOnce(true) // src/App.tsx, restored and still there

      // Simulate previous session state files on disk
      const prevSheet = {
        css: { a: 'color:red' },
        font_faces: {},
        global_css_files: [],
        imports: {},
        keyframes: {},
        properties: {},
      }
      const prevClassMap = { a: 0 }
      const prevFileMap = { 'src/App.tsx': 0 }

      const files: Record<string, string> = {
        [join('df', 'sheet.json')]: JSON.stringify(prevSheet),
        [join('df', 'classMap.json')]: JSON.stringify(prevClassMap),
        [join('df', 'fileMap.json')]: JSON.stringify(prevFileMap),
      }
      readFileSyncSpy.mockImplementation(
        withoutManifest((path) => files[path] ?? '{}'),
      )

      DevupUI({})

      // Verify previous state was imported before registerTheme
      expect(importSheetSpy).toHaveBeenCalledWith(prevSheet)
      expect(importClassMapSpy).toHaveBeenCalledWith(prevClassMap)
      expect(importFileMapSpy).toHaveBeenCalledWith(prevFileMap)
      expect(registerThemeSpy).toHaveBeenCalledWith({})

      // Verify stale port file was deleted before starting coordinator
      expect(unlinkSyncSpy).toHaveBeenCalledWith(join('df', 'coordinator.port'))
    })
    it('keys the loaders on the setup state without shipping it in the config', () => {
      process.env.TURBOPACK = '1'
      mockExistingTheme()
      mkdirSyncSpy.mockReturnValue('')
      writeFileSyncSpy.mockReturnValue(undefined)
      const setup = (theme: string) => {
        readFileSyncSpy.mockReturnValue(JSON.stringify({ theme }))
        const rules = DevupUI({}).turbopack?.rules as {
          './df/devup-ui/*.css': { options: { stateKey: string } }[]
          '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}': {
            loaders: { options: { stateKey: string } }[]
          }
        }
        const css = rules['./df/devup-ui/*.css'][0].options
        const source =
          rules['*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'].loaders[0].options
        expect(source.stateKey).toBe(css.stateKey)
        return { rules, stateKey: source.stateKey }
      }

      const first = setup('first')
      expect(JSON.stringify(first.rules)).not.toContain('first')
      expect(setup('first').stateKey).toBe(first.stateKey)
      expect(setup('second').stateKey).not.toBe(first.stateKey)
    })
    it('returns the config before the setup the loaders wait for runs', async () => {
      setNodeEnv('production')
      process.env.TURBOPACK = '1'
      const graphSpy = spyOn(importGraphModule, 'buildStaticImportGraph')
      let pending: Parameters<typeof coordinatorModule.startCoordinator>[0]
      startCoordinatorSpy.mockImplementation((options) => {
        pending = options
        return { close: mock() as () => void, ready: Promise.resolve() }
      })
      const keyOf = (config: ReturnType<typeof DevupUI>) =>
        JSON.stringify(config.turbopack?.rules)
      try {
        const config = DevupUI({})

        // The theme is registered and its types written before it returns,
        expect(registerThemeSpy).toHaveBeenCalledTimes(1)
        expect(writeFileSyncSpy).toHaveBeenCalledWith(
          join('df', 'theme.d.ts'),
          '',
        )
        // and the import graph built that chooses the files the loader is
        // left out for, but nothing the setup does has run.
        expect(graphSpy).toHaveBeenCalledTimes(1)
        expect(importSheetSpy).not.toHaveBeenCalled()
        expect(getCssSpy).not.toHaveBeenCalled()
        expect(pending!).toEqual({
          distDir: 'df',
          coordinatorPortFile: join('df', 'coordinator.port'),
          setup: expect.any(Function),
          // Next starts the build on this thread once the config returns:
          // the setup waits for that
          whenQuiet: true,
        })

        // The loaders are keyed the same as once the setup ran
        startCoordinatorSpy.mockImplementation(fakeCoordinator)
        expect(keyOf(DevupUI({}))).toBe(keyOf(config))
        // and the setup goes on with the graph its config built.
        expect(graphSpy).toHaveBeenCalledTimes(2)
      } finally {
        graphSpy.mockRestore()
      }
    })
    it.each([
      [new Error('css boom'), 'css boom'],
      ['plain boom', 'plain boom'],
    ])(
      'reports a setup that fails after the config returned (%p)',
      async (thrown, message) => {
        process.env.TURBOPACK = '1'
        const errorSpy = spyOn(console, 'error').mockImplementation(() => {})
        let ready: Promise<void> | undefined
        startCoordinatorSpy.mockImplementation((options) => {
          const coordinator = fakeCoordinator(options)
          ready = coordinator.ready
          return coordinator
        })
        getCssSpy.mockImplementation(() => {
          throw thrown
        })
        try {
          // The config itself is still made,
          expect(DevupUI({}).turbopack?.rules).toBeDefined()
          await settleTurboSetupsForTesting()

          // and the error every loader then answers with is logged once.
          expect(errorSpy).toHaveBeenCalledTimes(1)
          const [error] = errorSpy.mock.calls[0] as [Error]
          expect(error.message).toBe(
            `[devup-ui] Turbopack setup failed: ${message}`,
          )
          expect(error.cause).toBe(thrown)
          await expect(ready).rejects.toBe(error)
        } finally {
          errorSpy.mockRestore()
        }
      },
    )
    it('writes its own state next to another live process on the same distDir', () => {
      process.env.TURBOPACK = '1'
      const stateDir = join('df', `state.${process.pid}`)
      const portSpy = spyOn(
        coordinatorPortModule,
        'resolveCoordinatorPortFile',
      ).mockReturnValue(join('df', `coordinator.${process.pid}.port`))
      const staleSpy = spyOn(
        coordinatorPortModule,
        'removeStaleStateDirs',
      ).mockReturnValue(undefined)
      const prevSheet = { css: { a: 'color:red' } }
      readFileSyncSpy.mockImplementation(
        withoutManifest((path) =>
          path === join('df', 'sheet.json') ? JSON.stringify(prevSheet) : '{}',
        ),
      )
      try {
        const config = DevupUI({})

        expect(staleSpy).toHaveBeenCalledWith('df')
        expect(mkdirSyncSpy).toHaveBeenCalledWith(stateDir, { recursive: true })
        // It still restores what the shared state holds...
        expect(importSheetSpy).toHaveBeenCalledWith(prevSheet)
        // ...but writes only its own files.
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            coordinatorPortFile: join('df', `coordinator.${process.pid}.port`),
            sheetFile: join(stateDir, 'sheet.json'),
            classMapFile: join(stateDir, 'classMap.json'),
            fileMapFile: join(stateDir, 'fileMap.json'),
          }),
        )
        expect(writeFileSyncSpy).toHaveBeenCalledWith(
          join(stateDir, 'canonicalMap.json'),
          expect.any(String),
        )
        expect(writeFileSyncSpy).toHaveBeenCalledWith(
          join(stateDir, 'setup.bin'),
          expect.anything(),
        )
        const rule = config.turbopack?.rules?.[
          '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'
        ] as {
          loaders: { options: { coordinatorPortFile: string } }[]
        }
        expect(rule.loaders[0].options.coordinatorPortFile).toBe(
          join('df', `coordinator.${process.pid}.port`),
        )
      } finally {
        portSpy.mockRestore()
        staleSpy.mockRestore()
      }
    })
    it('should handle missing state files gracefully on first run', () => {
      process.env.TURBOPACK = '1'
      existsSyncSpy
        .mockReturnValueOnce(false) // distDir — doesn't exist
        .mockReturnValueOnce(false) // cssDir
        .mockReturnValueOnce(false) // gitignoreFile
        .mockReturnValueOnce(false) // devupFile

      // readFileSync throws for state files (they don't exist)
      readFileSyncSpy.mockImplementation((path: string) => {
        throw new Error(`ENOENT: no such file or directory, open '${path}'`)
      })

      // Should not throw — try-catch handles missing files
      DevupUI({})

      // importSheet should NOT have been called (readFileSync threw)
      expect(importSheetSpy).not.toHaveBeenCalled()
      expect(importClassMapSpy).not.toHaveBeenCalled()
      expect(importFileMapSpy).not.toHaveBeenCalled()

      // registerTheme should still be called with empty theme
      expect(registerThemeSpy).toHaveBeenCalledWith({})
    })
    it('reads the sources while Next starts up, before the setup runs', () => {
      process.env.TURBOPACK = '1'
      setNodeEnv('development')
      const reading = Promise.resolve()
      const prefetchSpy = spyOn(
        importGraphModule,
        'prefetchSourceFiles',
      ).mockReturnValue(reading)
      let prepared: Promise<unknown> | undefined
      startCoordinatorSpy.mockImplementation((options) => {
        prepared = 'prepared' in options ? options.prepared : undefined
        return { close: mock() as () => void, ready: Promise.resolve() }
      })
      try {
        DevupUI({})
        expect(prepared).toBe(reading)
        expect(startCoordinatorSpy).toHaveBeenCalledWith(
          expect.objectContaining({ whenQuiet: true }),
        )
        // Every directory the setup scans
        const cwd = process.cwd()
        expect(prefetchSpy).toHaveBeenCalledWith(
          expect.arrayContaining(
            ['src', 'app', 'pages'].map((dir) => resolve(cwd, dir)),
          ),
          expect.any(Map),
        )
      } finally {
        prefetchSpy.mockRestore()
      }
    })
    it('should start coordinator in development mode', async () => {
      process.env.TURBOPACK = '1'
      setNodeEnv('development')
      existsSyncSpy
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(true)
        .mockReturnValueOnce(false)
      writeFileSyncSpy.mockReturnValue(undefined)

      const closeMock = mock() as () => void
      startCoordinatorSpy.mockImplementation((options) => ({
        ...fakeCoordinator(options),
        close: closeMock,
      }))

      const exitHandlers: (() => void)[] = []
      const processOnSpy = spyOn(process, 'on').mockImplementation(
        (event: string, handler: (...args: unknown[]) => void) => {
          if (event === 'exit') exitHandlers.push(handler as () => void)
          return process
        },
      )

      try {
        DevupUI({})

        // Verify coordinator was started with correct options
        expect(coordinatorSetupSpy).toHaveBeenCalledWith({
          distDir: 'df',
          wasm: coordinatorModule.openCoordinatorCompiler('df', wasm),
          package: '@devup-ui/react',
          cssDir: resolve('df', 'devup-ui'),
          singleCss: false,
          sheetFile: join('df', 'sheet.json'),
          classMapFile: join('df', 'classMap.json'),
          fileMapFile: join('df', 'fileMap.json'),
          importAliases: {
            '@emotion/react': null,
            '@emotion/styled': 'styled',
            '@emotion/css': null,
            '@vanilla-extract/css': null,
            '@vanilla-extract/css-utils': null,
            'styled-components': 'styled',
          },
          coordinatorPortFile: join('df', 'coordinator.port'),
          canonicalMap: expect.any(Object),
          expectedBaseFiles: expect.any(Array),
          prewarmedFiles: [],
          prewarmedOutputs: expect.any(Map),
          sourceMap: true,
          watch: true,
          versionCss: true,
          persistInBackground: true,
          theme: {
            files: [resolve('devup.json')],
            reload: expect.any(Function),
          },
          structure: {
            root: resolve('src'),
            ignore: ['df', resolve('df', 'devup-ui')],
            stampDir: join('df', 'stamps'),
            initial: {
              canonicalMap: {},
              sources: new Map(),
              compiled: new Set(),
              removed: [],
            },
            plan: expect.any(Function),
            reserve: expect.any(Function),
            signature: expect.any(Function),
          },
        })
        // The coordinator registers an edited theme through the same path.
        const { theme } = coordinatorSetupSpy.mock.calls[0]![0] as {
          theme: { reload: () => string[] }
        }
        registerThemeSpy.mockClear()
        expect(theme.reload()).toEqual([resolve('devup.json')])
        expect(registerThemeSpy).toHaveBeenCalledWith({})
        expect(codeExtractSpy).not.toHaveBeenCalled()
        expect(codeExtractWithoutSourceMapSpy).not.toHaveBeenCalled()

        // Verify initial CSS file is written
        expect(writeFileSyncSpy).toHaveBeenCalledWith(
          join(resolve('df', 'devup-ui'), 'devup-ui.css'),
          '',
        )

        // Verify exit handler was registered and calls coordinator.close()
        expect(exitHandlers.length).toBeGreaterThan(0)
        exitHandlers[0]!()
        expect(closeMock).toHaveBeenCalledTimes(1)

        // Verify --inspect-brk env vars are NOT set
        expect(process.env.TURBOPACK_DEBUG_JS).toBeUndefined()
        expect(process.env.NODE_OPTIONS ?? '').not.toContain('--inspect-brk')
      } finally {
        processOnSpy.mockRestore()
      }
    })

    it('plans the structure again under next dev as a fresh start plans it', () => {
      process.env.TURBOPACK = '1'
      setNodeEnv('development')
      const removeFileSpy = spyOn(wasm, 'removeFile').mockReturnValue(true)
      const importCanonicalMapSpy = spyOn(wasm, 'importCanonicalMap')
      const reserveSpy = spyOn(wasm, 'reserveClassSlots')
      const mdxSpy = spyOn(mdxModule, 'listMdxFiles').mockImplementation(
        (root: string) => [join(root, 'doc.mdx'), join(root, 'gone.mdx')],
      )
      readFileSyncSpy.mockImplementation((path: unknown) => {
        if (String(path).endsWith('gone.mdx')) throw new Error('ENOENT')
        return String(path).endsWith('.mdx') ? '# doc' : '{}'
      })
      try {
        DevupUI({})
        const { structure } = coordinatorSetupSpy.mock.calls[0]![0] as {
          structure: NonNullable<
            coordinatorModule.CoordinatorOptions['structure']
          >
        }
        // What it read of each MDX document it can read
        expect([...structure.initial.sources.values()]).toEqual([
          '# doc',
          '# doc',
          '# doc',
        ])
        expect(mkdirSyncSpy).toHaveBeenCalledWith(join('df', 'stamps'), {
          recursive: true,
        })

        // A source the state holds styles of is gone
        exportFileMapSpy.mockReturnValue(JSON.stringify({ 'src/gone.tsx': 3 }))
        importCanonicalMapSpy.mockClear()
        reserveSpy.mockClear()
        const plan = structure.plan()
        expect(removeFileSpy).toHaveBeenCalledWith('src/gone.tsx')
        expect(plan.removed).toEqual(['src/gone.tsx'])
        // Dropped with no map, as a restore drops it, then the new map
        expect(importCanonicalMapSpy.mock.calls).toEqual([[{}], [{}]])
        expect(reserveSpy).toHaveBeenCalledTimes(1)
        structure.reserve()
        expect(reserveSpy).toHaveBeenCalledTimes(2)
        expect(structure.signature('src/a.tsx', "import './b'")).toBe(
          structure.signature('src/a.tsx', "import './b'; const a = 1"),
        )

        // The compiled files come from the plan's graph the first time the
        // watcher asks, and only then
        const compiledSpy = spyOn(importGraphModule, 'computeCompiledFiles')
        try {
          const compiled = plan.compiled
          expect(compiledSpy).toHaveBeenCalledTimes(1)
          expect(plan.compiled).toBe(compiled)
          expect(compiledSpy).toHaveBeenCalledTimes(1)
        } finally {
          compiledSpy.mockRestore()
        }
        // A plan whose graph failed compiles nothing it knows of
        const graphSpy = spyOn(
          importGraphModule,
          'buildStaticImportGraph',
        ).mockImplementation(() => {
          throw new Error('graph')
        })
        try {
          expect([...structure.plan().compiled]).toEqual([])
        } finally {
          graphSpy.mockRestore()
        }
      } finally {
        removeFileSpy.mockRestore()
        importCanonicalMapSpy.mockRestore()
        reserveSpy.mockRestore()
        mdxSpy.mockRestore()
      }
    })

    it('registers the Tailwind CSS theme and watches its files', () => {
      process.env.TURBOPACK = '1'
      const tailwindSpy = spyOn(
        importGraphModule,
        'findTailwindCss',
      ).mockReturnValue({
        file: resolve('app.css'),
        files: [resolve('app.css'), resolve('tokens.css')],
        css: '@import "tailwindcss";',
      })
      try {
        const config = DevupUI({})

        expect(registerThemeSpy).toHaveBeenCalledWith({
          tailwindCss: '@import "tailwindcss";',
        })
        const rule = config.turbopack?.rules?.[
          '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'
        ] as {
          loaders: { options: { themeFiles: string[] } }[]
        }
        expect(rule.loaders[0].options.themeFiles).toEqual([
          'devup.json',
          'app.css',
          'tokens.css',
        ])
      } finally {
        tailwindSpy.mockRestore()
      }
    })

    it('hands the coordinator the full compiled-file set, not the static-only route map', () => {
      process.env.TURBOPACK = '1'
      process.env.DEVUP_UI_PROFILE = '1'
      const profileSpy = spyOn(console, 'info').mockImplementation(() => {})
      // The base sheet must wait for lazily-loaded modules too, so
      // expectedBaseFiles comes from computeCompiledFiles (static + dynamic
      // edges) rather than computeFileRoutes (static edges only). Using the
      // route map here served the sheet before any dynamic() module extracted.
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx', 'src/lazy/panel.tsx'])
      const routesSpy = spyOn(
        importGraphModule,
        'computeFileRoutes',
      ).mockReturnValue({ 'src/app/page.tsx': [0] })
      const events: string[] = []
      codeExtractWithoutSourceMapSpy.mockImplementation(
        (filename: string, contents: string) => {
          events.push(`extract:${filename}`)
          return Object.assign(createCodeExtractResult(contents), {
            dependencies: [`${filename}.tokens.ts`],
          })
        },
      )
      startCoordinatorSpy.mockImplementation((options) => {
        events.push('startCoordinator')
        return fakeCoordinator(options)
      })
      try {
        DevupUI({}, { atomHoist: 0 })

        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            expectedBaseFiles: ['src/app/page.tsx', 'src/lazy/panel.tsx'],
            prewarmedFiles: ['src/app/page.tsx', 'src/lazy/panel.tsx'],
          }),
        )
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(2)
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledWith(
          'src/app/page.tsx',
          '{}',
          '@devup-ui/react',
          expect.any(String),
          false,
          false,
          true,
          expect.anything(),
        )
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledWith(
          'src/lazy/panel.tsx',
          '{}',
          '@devup-ui/react',
          expect.any(String),
          false,
          false,
          true,
          expect.anything(),
        )
        // The coordinator starts first, and runs the setup that prewarms.
        expect(events).toEqual([
          'startCoordinator',
          'extract:src/app/page.tsx',
          'extract:src/lazy/panel.tsx',
        ])
        const coordinatorOptions = coordinatorSetupSpy.mock.calls[0]?.[0]
        expect(coordinatorOptions?.prewarmedOutputs).toEqual(
          new Map([
            [
              'src/app/page.tsx',
              expect.objectContaining({
                code: '{}',
                source: '{}',
                dependencies: ['src/app/page.tsx.tokens.ts'],
              }),
            ],
            [
              'src/lazy/panel.tsx',
              expect.objectContaining({
                code: '{}',
                source: '{}',
                dependencies: ['src/lazy/panel.tsx.tokens.ts'],
              }),
            ],
          ]),
        )
        const profiles: Record<string, unknown>[] = profileSpy.mock.calls
          .map(([value]) => value)
          .filter(
            (value): value is string =>
              typeof value === 'string' &&
              value.startsWith('[devup-ui:profile] '),
          )
          .map((value) => JSON.parse(value.slice('[devup-ui:profile] '.length)))
        const prewarmProfile = profiles.find(
          ({ phase }) => phase === 'next.prewarm',
        )
        expect(prewarmProfile).toMatchObject({
          collectMs: expect.any(Number),
          extractMs: expect.any(Number),
          files: 2,
          phase: 'next.prewarm',
          readMs: expect.any(Number),
          sourceBytes: Buffer.byteLength('{}') * 2,
        })
        expect(profiles).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ phase: 'next.initialCss' }),
            expect.objectContaining({ phase: 'next.deferredSetup' }),
            expect.objectContaining({ phase: 'next.setup' }),
          ]),
        )
        // the static-only route map is not consulted outside atom-hoist mode
        expect(routesSpy).not.toHaveBeenCalled()
      } finally {
        profileSpy.mockRestore()
        compiledSpy.mockRestore()
        routesSpy.mockRestore()
      }
    })

    it('has the coordinator wait for compiled MDX it does not prewarm', () => {
      process.env.TURBOPACK = '1'
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      const mdxSpy = spyOn(
        mdxModule,
        'collectCompiledMdxFiles',
      ).mockReturnValue(['src/app/docs/page.mdx'])
      try {
        DevupUI({ pageExtensions: ['tsx', 'mdx'] }, {})

        expect(mdxSpy).toHaveBeenCalledWith({
          cwd: process.cwd(),
          srcDir: resolve('src'),
          pageExtensions: ['tsx', 'mdx'],
          compiledFiles: ['src/app/page.tsx'],
        })
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            expectedBaseFiles: ['src/app/page.tsx', 'src/app/docs/page.mdx'],
            prewarmedFiles: ['src/app/page.tsx'],
          }),
        )

        // Without a deterministic set there is nothing to add MDX to.
        mdxSpy.mockClear()
        compiledSpy.mockReturnValue([])
        DevupUI({}, {})
        expect(mdxSpy).not.toHaveBeenCalled()

        compiledSpy.mockReturnValue(['src/app/page.tsx'])
        mdxSpy.mockImplementation(() => {
          throw new Error('mdx boom')
        })
        const warnSpy = spyOn(console, 'warn').mockImplementation(() => {})
        try {
          coordinatorSetupSpy.mockClear()
          DevupUI({}, {})
          expect(warnSpy).toHaveBeenCalledWith(
            '[devup-ui] Turbopack MDX scan failed: mdx boom. The production stylesheet does not wait for MDX documents, so classes only they use can be missing from it.',
          )
          expect(coordinatorSetupSpy).toHaveBeenCalledWith(
            expect.objectContaining({
              expectedBaseFiles: ['src/app/page.tsx'],
            }),
          )
        } finally {
          warnSpy.mockRestore()
        }
      } finally {
        compiledSpy.mockRestore()
        mdxSpy.mockRestore()
      }
    })

    it('leaves the compiled files and MDX documents out under next dev', () => {
      process.env.TURBOPACK = '1'
      setNodeEnv('development')
      // `next dev` never waits on `/css`, so nothing reads them
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      const mdxSpy = spyOn(
        mdxModule,
        'collectCompiledMdxFiles',
      ).mockReturnValue(['src/app/docs/page.mdx'])
      try {
        DevupUI({ pageExtensions: ['tsx', 'mdx'] }, {})

        expect(compiledSpy).not.toHaveBeenCalled()
        expect(mdxSpy).not.toHaveBeenCalled()
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({ expectedBaseFiles: [] }),
        )
      } finally {
        compiledSpy.mockRestore()
        mdxSpy.mockRestore()
      }
    })

    it('preloads only large production graphs without source maps', () => {
      process.env.TURBOPACK = '1'
      const page = resolve('src/app/page.tsx')
      const files = [
        page,
        ...Array.from({ length: 63 }, (_, i) => resolve('src/C' + i + '.tsx')),
      ]
      const graph = {
        ...createSingleFileGraph(page),
        files,
        fileSet: new Set(files),
      }
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue(graph)
      const read = spyOn(importGraphModule, 'readSource').mockReturnValue(
        "import { Box } from '@devup-ui/react'",
      )
      try {
        for (const productionBrowserSourceMaps of [true, false]) {
          const config = DevupUI({ productionBrowserSourceMaps })
          const rule = config.turbopack?.rules?.[
            '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'
          ] as {
            loaders: { options: { preload?: boolean } }[]
          }
          expect(rule.loaders[0].options.preload).toBe(
            productionBrowserSourceMaps ? undefined : true,
          )
        }
      } finally {
        graphSpy.mockRestore()
        read.mockRestore()
      }
    })

    it('prewarms source candidates hidden from the route closure', () => {
      process.env.TURBOPACK = '1'
      const page = resolve('src/app/page.tsx')
      const templateTarget = resolve('src/demos/template-target.tsx')
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue({
        files: [page, templateTarget],
        fileSet: new Set([page, templateTarget]),
        staticImports: new Map([
          [page, new Set<string>()],
          [templateTarget, new Set<string>()],
        ]),
        staticImporters: new Map([
          [page, new Set<string>()],
          [templateTarget, new Set<string>()],
        ]),
        dynamicTargets: new Set(),
        dynamicImports: new Map([
          [page, new Set<string>()],
          [templateTarget, new Set<string>()],
        ]),
        externalImports: new Map([
          [page, new Set<string>()],
          [templateTarget, new Set<string>()],
        ]),
      })
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      try {
        DevupUI({})

        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            expectedBaseFiles: ['src/app/page.tsx'],
            prewarmedFiles: [
              'src/app/page.tsx',
              'src/demos/template-target.tsx',
            ],
          }),
        )
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(2)
      } finally {
        graphSpy.mockRestore()
        compiledSpy.mockRestore()
      }
    })

    it('skips an unreachable file it cannot extract with a warning, and goes on', () => {
      process.env.TURBOPACK = '1'
      // Given a dead file no route imports, which does not parse.
      const [page, dead, late] = [
        'src/app/page.tsx',
        'src/dead.tsx',
        'src/late.tsx',
      ].map((file) => resolve(file))
      const files = [page, dead, late]
      const graphSpy = spyOn(
        importGraphModule,
        'buildStaticImportGraph',
      ).mockReturnValue({
        files,
        fileSet: new Set(files),
        staticImports: new Map(files.map((file) => [file, new Set<string>()])),
        staticImporters: new Map(
          files.map((file) => [file, new Set<string>()]),
        ),
        dynamicTargets: new Set(),
        dynamicImports: new Map(files.map((file) => [file, new Set<string>()])),
        externalImports: new Map(
          files.map((file) => [file, new Set<string>()]),
        ),
      })
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx'])
      codeExtractWithoutSourceMapSpy.mockImplementation(
        (filename: string, contents: string) => {
          if (filename === 'src/dead.tsx')
            throw new Error('Cannot parse source: Unexpected token')
          return createCodeExtractResult(contents)
        },
      )
      const warn = spyOn(console, 'warn').mockImplementation(() => {})
      try {
        // When the production prewarm runs, the build is not failed.
        expect(() => DevupUI({})).not.toThrow()

        // Then the dead file is named, left out, and the files after it prewarm.
        expect(warn).toHaveBeenCalledWith(
          '[devup-ui] Turbopack prewarm of src/dead.tsx failed: Cannot parse source: Unexpected token. The file is skipped; if Next.js compiles it, the build fails with this error.',
        )
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(3)
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            expectedBaseFiles: ['src/app/page.tsx'],
            prewarmedFiles: ['src/app/page.tsx', 'src/late.tsx'],
          }),
        )
        const coordinatorOptions = coordinatorSetupSpy.mock.calls[0]?.[0]
        expect([
          ...(coordinatorOptions?.prewarmedOutputs?.keys() ?? []),
        ]).toEqual(['src/app/page.tsx', 'src/late.tsx'])
      } finally {
        warn.mockRestore()
        graphSpy.mockRestore()
        compiledSpy.mockRestore()
      }
    })

    describe('files extracting leaves unchanged', () => {
      const ruleKey = '*.{tsx,ts,mts,cts,jsx,js,mjs,cjs}'
      const conditionOf = (config: ReturnType<typeof DevupUI>) =>
        (
          config.turbopack?.rules?.[ruleKey] as {
            condition: {
              all?: { not: { path: RegExp } }[]
              not?: { path: RegExp }
            }
          }
        ).condition
      let graphSpy: ReturnType<typeof spyOn>
      let compiledSpy: ReturnType<typeof spyOn>
      beforeEach(() => {
        process.env.TURBOPACK = '1'
        // Given a page and a component: only the component uses Devup UI
        const [page, card] = ['src/app/page.tsx', 'src/card.tsx'].map((file) =>
          resolve(file),
        )
        readFileSyncSpy.mockImplementation((path: fs.PathOrFileDescriptor) =>
          String(path) === card
            ? "import { Box } from '@devup-ui/react'\nexport function Card() { return <Box p={1} /> }"
            : String(path) === page
              ? "import { Card } from '../card'\nexport default function Page() { return <Card /> }"
              : '{}',
        )
        const files = [page, card]
        graphSpy = spyOn(
          importGraphModule,
          'buildStaticImportGraph',
        ).mockImplementation(() => ({
          files,
          fileSet: new Set(files),
          staticImports: new Map([
            [page, new Set([card])],
            [card, new Set<string>()],
          ]),
          staticImporters: new Map([
            [page, new Set<string>()],
            [card, new Set([page])],
          ]),
          dynamicTargets: new Set(),
          dynamicImports: new Map(files.map((file) => [file, new Set()])),
          externalImports: new Map([
            [page, new Set<string>()],
            [card, new Set(['@devup-ui/react'])],
          ]),
        }))
        compiledSpy = spyOn(
          importGraphModule,
          'computeCompiledFiles',
        ).mockReturnValue(['src/app/page.tsx', 'src/card.tsx'])
      })
      afterEach(() => {
        graphSpy.mockRestore()
        compiledSpy.mockRestore()
      })

      it('leaves the loader out for them in a production build, reusing the graph', () => {
        setNodeEnv('production')
        // When
        const config = DevupUI({})
        // Then the page keeps no loader, the component does
        const condition = conditionOf(config)
        const skip = condition.all![1].not.path
        expect(condition.all![0]).toEqual({
          not: { path: expect.any(RegExp) },
        })
        expect(skip.test('src/app/page.tsx')).toBe(true)
        expect(skip.test('src/card.tsx')).toBe(false)
        // The setup prewarmed both and went on with the config's graph
        expect(graphSpy).toHaveBeenCalledTimes(1)
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            prewarmedFiles: ['src/app/page.tsx', 'src/card.tsx'],
          }),
        )
      })

      it('keeps the loader on every file under next dev', () => {
        setNodeEnv('development')
        const condition = conditionOf(DevupUI({}))
        expect(condition.all).toBeUndefined()
        expect(condition.not).toEqual({ path: expect.any(RegExp) })
      })

      it('keeps the loader on every file when the graph fails at config time', () => {
        setNodeEnv('production')
        const warn = spyOn(console, 'warn').mockImplementation(() => {})
        graphSpy.mockImplementation(() => {
          throw new Error('graph boom')
        })
        try {
          expect(conditionOf(DevupUI({})).all).toBeUndefined()
          // The setup tried again and reported it
          expect(graphSpy).toHaveBeenCalledTimes(2)
          expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('graph boom'),
          )
        } finally {
          warn.mockRestore()
        }
      })

      it('fails the setup, naming the file, when extracting one changes it', () => {
        setNodeEnv('production')
        // Given an extractor that, against the graph, rewrites the page
        codeExtractWithoutSourceMapSpy.mockImplementation(
          (filename: string, contents: string) =>
            createCodeExtractResult(
              filename === 'src/app/page.tsx' ? `${contents}\n// x` : contents,
            ),
        )
        startCoordinatorSpy.mockImplementation((options) => {
          // Then the setup the loaders wait for fails, naming the page
          expect(() => (options as { setup: () => unknown }).setup()).toThrow(
            '[devup-ui] Turbopack setup failed: src/app/page.tsx needs the Devup UI loader',
          )
          return { close: mock() as () => void, ready: Promise.resolve() }
        })
        // When
        DevupUI({})
        expect(startCoordinatorSpy).toHaveBeenCalledTimes(1)
      })
    })

    it('prewarms the same complete file set in singleCss mode', () => {
      process.env.TURBOPACK = '1'
      const compiledSpy = spyOn(
        importGraphModule,
        'computeCompiledFiles',
      ).mockReturnValue(['src/app/page.tsx', 'src/app/card.tsx'])
      try {
        DevupUI({}, { singleCss: true })

        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(2)
        expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledWith(
          'src/app/card.tsx',
          '{}',
          '@devup-ui/react',
          expect.any(String),
          true,
          false,
          true,
          expect.anything(),
        )
        expect(coordinatorSetupSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            singleCss: true,
            prewarmedFiles: ['src/app/card.tsx', 'src/app/page.tsx'],
          }),
        )
      } finally {
        compiledSpy.mockRestore()
      }
    })

    it('does not enable atom hoisting when atomHoist is explicitly zero', () => {
      process.env.TURBOPACK = '1'
      const setAtomHoistSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(
        undefined,
      )
      const importFileRoutesSpy = spyOn(
        wasm,
        'importFileRoutes',
      ).mockReturnValue(undefined)
      const importCanonicalMapSpy = spyOn(
        wasm,
        'importCanonicalMap',
      ).mockReturnValue(undefined)
      try {
        DevupUI({}, { atomHoist: 0 })
        expect(setAtomHoistSpy).not.toHaveBeenCalled()
        expect(importFileRoutesSpy).not.toHaveBeenCalled()
        // single-importer collapse still runs (it is the always-on default)
        expect(importCanonicalMapSpy).toHaveBeenCalled()
      } finally {
        setAtomHoistSpy.mockRestore()
        importFileRoutesSpy.mockRestore()
        importCanonicalMapSpy.mockRestore()
      }
    })

    describe('default regressions', () => {
      let canonicalSpy: ReturnType<typeof spyOn>
      let routesSpy: ReturnType<typeof spyOn>
      let compiledSpy: ReturnType<typeof spyOn>
      let importRoutesSpy: ReturnType<typeof spyOn>
      let thresholdSpy: ReturnType<typeof spyOn>

      beforeEach(() => {
        process.env.TURBOPACK = '1'
        setNodeEnv('production')
        canonicalSpy = spyOn(
          importGraphModule,
          'buildCanonicalMap',
        ).mockReturnValue({})
        routesSpy = spyOn(
          importGraphModule,
          'computeFileRoutes',
        ).mockReturnValue({
          'src/app/layout.tsx': [0, 1],
          'src/app/a/page.tsx': [0],
          'src/app/b/page.tsx': [1],
        })
        compiledSpy = spyOn(
          importGraphModule,
          'computeCompiledFiles',
        ).mockReturnValue(['src/app/a/page.tsx', 'src/app/b/page.tsx'])
        importRoutesSpy = spyOn(wasm, 'importFileRoutes').mockReturnValue(
          undefined,
        )
        thresholdSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(undefined)
      })

      afterEach(() => {
        canonicalSpy.mockRestore()
        routesSpy.mockRestore()
        compiledSpy.mockRestore()
        importRoutesSpy.mockRestore()
        thresholdSpy.mockRestore()
      })

      it.each([undefined, 0, -1, NaN, Infinity, -Infinity, 0.5, 1, 2, 3])(
        'availability: keeps per-file mode for request %s',
        (atomHoist) => {
          // Given: multi-route reach and legacy whole-file hoisting are available.
          process.env.DEVUP_HOIST_V = '3'
          const warningSpy = spyOn(console, 'warn').mockImplementation(() => {})
          try {
            // When: Turbopack receives the numeric request.
            DevupUI({}, { atomHoist })
            // Then: only explicit finite positive requests warn; none install atoms.
            expect(routesSpy).not.toHaveBeenCalled()
            expect(importRoutesSpy).not.toHaveBeenCalled()
            expect(thresholdSpy).not.toHaveBeenCalled()
            expect(canonicalSpy).toHaveBeenCalledWith(
              expect.objectContaining({ hoistV: 3 }),
            )
            expect(warningSpy).toHaveBeenCalledTimes(
              atomHoist !== undefined &&
                Number.isFinite(atomHoist) &&
                atomHoist > 0
                ? 1
                : 0,
            )
          } finally {
            warningSpy.mockRestore()
          }
        },
      )

      it.each([
        ['omitted', {}],
        ['undefined', { atomHoist: undefined }],
      ])(
        'keeps omitted atomHoist %s silent without consulting route reach',
        (_label, options) => {
          const warningSpy = spyOn(console, 'warn').mockImplementation(() => {})
          try {
            DevupUI({}, options)
            expect(routesSpy).not.toHaveBeenCalled()
            expect(importRoutesSpy).not.toHaveBeenCalled()
            expect(thresholdSpy).not.toHaveBeenCalled()
            expect(warningSpy).not.toHaveBeenCalled()
          } finally {
            warningSpy.mockRestore()
          }
        },
      )

      it.each([0, -1, NaN, Infinity, -Infinity])(
        'keeps legacy OFF for atomHoist %s',
        (atomHoist) => {
          // Given: a valid multi-route fixture, so fallback cannot hide enabling.
          // When: an explicitly disabled numeric option is supplied.
          DevupUI({}, { atomHoist })
          // Then: collapse remains active but atom reach is not consulted.
          expect(canonicalSpy).toHaveBeenCalled()
          expect(routesSpy).not.toHaveBeenCalled()
          expect(importRoutesSpy).not.toHaveBeenCalled()
          expect(thresholdSpy).not.toHaveBeenCalled()
        },
      )

      it('defers a custom threshold above the minimum until reservation lands', () => {
        // Given: two routes; the threshold must not be replaced by the default.
        // When: the caller requests three routes.
        DevupUI({}, { atomHoist: 3 })
        // Then: unavailable atom hoisting never installs a threshold.
        expect(thresholdSpy).not.toHaveBeenCalled()
        expect(routesSpy).not.toHaveBeenCalled()
      })

      it.each([
        ['omitted', {}],
        ['undefined', { atomHoist: undefined }],
        ['enabled', { atomHoist: 2 }],
      ])(
        'ignores %s atomHoist before planning in actual singleCss mode',
        (_label, options) => {
          // Given: legacy whole-file hoisting and an explicit-OFF single sheet.
          process.env.DEVUP_HOIST_V = '3'
          const off = DevupUI({}, { singleCss: true, atomHoist: 0 })
          const offExtractions = [...codeExtractWithoutSourceMapSpy.mock.calls]
          expect(offExtractions).toHaveLength(2)
          codeExtractWithoutSourceMapSpy.mockClear()
          canonicalSpy.mockClear()

          // When: only the atom option changes.
          const on = DevupUI({}, { singleCss: true, ...options })

          // Then: reach/threshold, legacy policy, IDs, imports and loader config agree.
          expect(routesSpy).not.toHaveBeenCalled()
          expect(importRoutesSpy).not.toHaveBeenCalled()
          expect(thresholdSpy).not.toHaveBeenCalled()
          expect(canonicalSpy).toHaveBeenCalledWith(
            expect.objectContaining({ hoistV: 3 }),
          )
          expect(codeExtractWithoutSourceMapSpy.mock.calls).toEqual(
            offExtractions,
          )
          expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledWith(
            'src/app/a/page.tsx',
            '{}',
            '@devup-ui/react',
            expect.any(String),
            true,
            false,
            true,
            expect.anything(),
          )
          expect(on.turbopack?.rules).toEqual(off.turbopack?.rules)
        },
      )
    })

    it('preserves single-importer collapse but defers atom reach when atomHoist is set', () => {
      process.env.TURBOPACK = '1'
      // 4 distinct leaf routes (ids 0..3); layout shared by all four.
      const computeSpy = spyOn(
        importGraphModule,
        'computeFileRoutes',
      ).mockReturnValue({
        'src/app/layout.tsx': [0, 1, 2, 3],
        'src/app/a/page.tsx': [0],
        'src/app/b/page.tsx': [1],
        'src/app/c/page.tsx': [2],
        'src/app/d/page.tsx': [3],
      })
      const importFileRoutesSpy = spyOn(
        wasm,
        'importFileRoutes',
      ).mockReturnValue(undefined)
      const setAtomHoistSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(
        undefined,
      )
      // Collapse must still run while atom hoisting is unavailable.
      const importCanonicalMapSpy = spyOn(
        wasm,
        'importCanonicalMap',
      ).mockReturnValue(undefined)
      try {
        DevupUI({}, { atomHoist: 2 })
        expect(computeSpy).not.toHaveBeenCalled()
        expect(importFileRoutesSpy).not.toHaveBeenCalled()
        expect(setAtomHoistSpy).not.toHaveBeenCalled()
        // composition: collapse pre-pass also ran
        expect(importCanonicalMapSpy).toHaveBeenCalled()
      } finally {
        computeSpy.mockRestore()
        importFileRoutesSpy.mockRestore()
        setAtomHoistSpy.mockRestore()
        importCanonicalMapSpy.mockRestore()
      }
    })

    it('defers even the former minimum-clamped atomHoist request', () => {
      process.env.TURBOPACK = '1'
      const computeSpy = spyOn(
        importGraphModule,
        'computeFileRoutes',
      ).mockReturnValue({
        'src/app/a/page.tsx': [0],
        'src/app/b/page.tsx': [1],
      })
      const setAtomHoistSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(
        undefined,
      )
      try {
        DevupUI({}, { atomHoist: 1 })
        expect(computeSpy).not.toHaveBeenCalled()
        expect(setAtomHoistSpy).not.toHaveBeenCalled()
      } finally {
        computeSpy.mockRestore()
        setAtomHoistSpy.mockRestore()
      }
    })

    it('keeps atom hoisting off when fewer than two routes exist', () => {
      process.env.TURBOPACK = '1'
      const computeSpy = spyOn(
        importGraphModule,
        'computeFileRoutes',
      ).mockReturnValue({ 'src/app/a/page.tsx': [0] })
      const setAtomHoistSpy = spyOn(wasm, 'setAtomHoist').mockReturnValue(
        undefined,
      )
      try {
        DevupUI({}, { atomHoist: 2 })
        expect(setAtomHoistSpy).not.toHaveBeenCalled()
      } finally {
        computeSpy.mockRestore()
        setAtomHoistSpy.mockRestore()
      }
    })
  })
})
