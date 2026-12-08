import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import * as fsPromises from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as nodePath from 'node:path'
import { join } from 'node:path'

import * as pluginUtils from '@devup-ui/plugin-utils'
import {
  ComponentMarkerLedger,
  type DevupCompilerOutput,
  loadCompiler,
  registerMarkerLedger,
  resetMarkerProcessState,
} from '@devup-ui/plugin-utils'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'

import type { DevupUILoaderOptions } from '../loader'
import devupUILoader from '../loader'
import { extractionKey, type WarmedOutput, warmedOutputs } from '../warmed'

const wasm = loadCompiler('wasm')

type CodeExtractResult = DevupCompilerOutput
type LoaderThis = ThisParameterType<typeof devupUILoader>
type LoaderCallback = ReturnType<LoaderThis['async']>
interface TestLoaderContext extends Pick<
  LoaderThis,
  'async' | 'resourcePath' | 'addDependency' | 'sourceMap'
> {
  getOptions: () => Partial<DevupUILoaderOptions>
  _compiler?: {
    __DEVUP_CACHE: string
    options?: { resolve: { conditionNames?: string[] } }
  }
}

function createCodeExtractResult(
  overrides: Partial<CodeExtractResult> = {},
): CodeExtractResult {
  return {
    code: '',
    css: '',
    cssFile: undefined,
    updatedBaseStyle: false,
    map: undefined,
    dependencies: [],
    givenMarkers: [],
    selectedMarkers: [],
    free: () => {},
    [Symbol.dispose]: () => {},
    ...overrides,
  }
}

function createLoaderContext(
  options: Partial<DevupUILoaderOptions>,
  callback: LoaderCallback,
  resourcePath = 'index.tsx',
  overrides: Partial<TestLoaderContext> = {},
): LoaderThis {
  return {
    getOptions: () => ({ engine: 'wasm', ...options }),
    async: mock().mockReturnValue(callback),
    resourcePath,
    addDependency: mock(),
    ...overrides,
  } as unknown as LoaderThis
}

let codeExtractSpy: ReturnType<typeof spyOn>
let exportClassMapSpy: ReturnType<typeof spyOn>
let exportFileMapSpy: ReturnType<typeof spyOn>
let exportSheetSpy: ReturnType<typeof spyOn>
let getCssSpy: ReturnType<typeof spyOn>
let getDefaultThemeSpy: ReturnType<typeof spyOn>
let getThemeInterfaceSpy: ReturnType<typeof spyOn>
let importClassMapSpy: ReturnType<typeof spyOn>
let importFileMapSpy: ReturnType<typeof spyOn>
let importSheetSpy: ReturnType<typeof spyOn>
let registerThemeSpy: ReturnType<typeof spyOn>
let setDebugSpy: ReturnType<typeof spyOn>
let setPrefixSpy: ReturnType<typeof spyOn>
let writeFileSpy: ReturnType<typeof spyOn>
let dateNowSpy: ReturnType<typeof spyOn>

beforeEach(() => {
  codeExtractSpy = spyOn(wasm, 'codeExtract').mockReturnValue(
    createCodeExtractResult(),
  )
  exportClassMapSpy = spyOn(wasm, 'exportClassMap').mockReturnValue('{}')
  exportFileMapSpy = spyOn(wasm, 'exportFileMap').mockReturnValue('{}')
  exportSheetSpy = spyOn(wasm, 'exportSheet').mockReturnValue('{}')
  getCssSpy = spyOn(wasm, 'getCss').mockReturnValue('')
  getDefaultThemeSpy = spyOn(wasm, 'getDefaultTheme').mockReturnValue(undefined)
  getThemeInterfaceSpy = spyOn(wasm, 'getThemeInterface').mockReturnValue('')
  importClassMapSpy = spyOn(wasm, 'importClassMap').mockReturnValue(undefined)
  importFileMapSpy = spyOn(wasm, 'importFileMap').mockReturnValue(undefined)
  importSheetSpy = spyOn(wasm, 'importSheet').mockReturnValue(undefined)
  registerThemeSpy = spyOn(wasm, 'registerTheme').mockReturnValue(undefined)
  setDebugSpy = spyOn(wasm, 'setDebug').mockReturnValue(undefined)
  setPrefixSpy = spyOn(wasm, 'setPrefix').mockReturnValue(undefined)
  writeFileSpy = spyOn(fsPromises, 'writeFile').mockResolvedValue(undefined)
  dateNowSpy = spyOn(Date, 'now').mockReturnValue(0)
})

afterEach(() => {
  codeExtractSpy.mockRestore()
  exportClassMapSpy.mockRestore()
  exportFileMapSpy.mockRestore()
  exportSheetSpy.mockRestore()
  getCssSpy.mockRestore()
  getDefaultThemeSpy.mockRestore()
  getThemeInterfaceSpy.mockRestore()
  importClassMapSpy.mockRestore()
  importFileMapSpy.mockRestore()
  importSheetSpy.mockRestore()
  registerThemeSpy.mockRestore()
  setDebugSpy.mockRestore()
  setPrefixSpy.mockRestore()
  writeFileSpy.mockRestore()
  dateNowSpy.mockRestore()
})

const waitFor = async (fn: () => void, timeout = 1000) => {
  const start = performance.now()
  while (performance.now() - start < timeout) {
    try {
      fn()
      return
    } catch {
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  fn()
}

describe('devupUILoader', () => {
  it.each(['snapshot', 'map', 'success'] as const)(
    'releases output exactly once when %s completes',
    async (stage) => {
      // Given
      let released = false
      const free = mock(() => {
        released = true
      })
      const failure = new Error('getter failed')
      codeExtractSpy.mockReturnValue({
        ...createCodeExtractResult(),
        get code() {
          expect(released).toBe(false)
          if (stage === 'snapshot') throw failure
          return 'detached code'
        },
        map: stage === 'map' ? '{' : undefined,
        free,
      })
      const callback = mock()
      const context = createLoaderContext(
        { package: 'package', cssDir: 'df', singleCss: true },
        callback,
      )
      // When
      devupUILoader.call(context, Buffer.from('source'), undefined)
      await Promise.resolve()
      // Then
      expect(free).toHaveBeenCalledTimes(1)
      expect(released).toBe(true)
      switch (stage) {
        case 'snapshot':
          expect(callback).toHaveBeenCalledWith(failure)
          break
        case 'map':
          expect(callback).toHaveBeenCalledWith(expect.any(SyntaxError))
          break
        case 'success':
          expect(callback).toHaveBeenCalledWith(null, 'detached code', null)
          break
      }
    },
  )

  it('resolves imports to cwd-relative ids and depends on the modules read', async () => {
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ dependencies: ['src/tokens.ts'] }),
      )
      const callback = mock()
      const t = createLoaderContext(
        {
          package: 'package',
          cssDir: 'cssDir',
          sheetFile: 'sheetFile',
          classMapFile: 'classMapFile',
          fileMapFile: 'fileMapFile',
          watch: false,
          singleCss: true,
        },
        callback,
      )
      devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')
      await waitFor(() => expect(callback).toHaveBeenCalled())
      expect(t.addDependency).toHaveBeenCalledWith(
        nodePath.resolve('src/tokens.ts'),
      )
      const resolveModule = setModuleResolverSpy.mock.calls[0][0] as (
        specifier: string,
        importer: string,
      ) => { path: string } | undefined
      expect(resolveModule('./loader.test', import.meta.path)?.path).toBe(
        nodePath
          .relative(process.cwd(), import.meta.path)
          .replaceAll('\\', '/'),
      )
    } finally {
      setModuleResolverSpy.mockRestore()
    }
  })

  it('resolves packages with the conditions of the compiler and keeps one resolver per set', async () => {
    const root = mkdtempSync(join(tmpdir(), 'devup-ui-loader-conditions-'))
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      mkdirSync(join(root, 'node_modules/split'), { recursive: true })
      writeFileSync(
        join(root, 'node_modules/split/package.json'),
        JSON.stringify({
          exports: { browser: './browser.js', node: './node.js' },
        }),
      )
      writeFileSync(join(root, 'node_modules/split/browser.js'), 'browser')
      writeFileSync(join(root, 'node_modules/split/node.js'), 'node')
      codeExtractSpy.mockReturnValue(createCodeExtractResult())
      const load = async (conditionNames: string[]) => {
        const callback = mock()
        devupUILoader.bind(
          createLoaderContext(
            { package: 'package', cssDir: 'cssDir', singleCss: true },
            callback,
            'index.tsx',
            {
              _compiler: {
                __DEVUP_CACHE: '',
                options: { resolve: { conditionNames } },
              },
            },
          ),
        )(Buffer.from('code'), 'index.tsx')
        await waitFor(() => expect(callback).toHaveBeenCalled())
        const resolveModule = setModuleResolverSpy.mock.calls.at(-1)?.[0] as (
          specifier: string,
          importer: string,
        ) => { code: string } | undefined
        return resolveModule
      }
      const browser = await load(['browser'])
      expect(browser('split', join(root, 'App.tsx'))?.code).toBe('browser')
      expect(await load(['browser'])).toBe(browser)
      const node = await load(['node'])
      expect(node('split', join(root, 'App.tsx'))?.code).toBe('node')
    } finally {
      setModuleResolverSpy.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('extracts under ids relative to the project root, not the cwd', async () => {
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      const root = nodePath.resolve('apps', 'web')
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ dependencies: ['src/tokens.ts'] }),
      )
      const callback = mock()
      const t = createLoaderContext(
        {
          package: 'package',
          root,
          cssDir: join(root, 'df', 'devup-ui'),
          sheetFile: 'sheetFile',
          classMapFile: 'classMapFile',
          fileMapFile: 'fileMapFile',
          watch: false,
          singleCss: true,
        },
        callback,
        join(root, 'src', 'Card.tsx'),
      )
      devupUILoader.bind(t)(Buffer.from('code'), 'Card.tsx')
      await waitFor(() => expect(callback).toHaveBeenCalled())
      expect(codeExtractSpy.mock.calls[0]?.[0]).toBe('src/Card.tsx')
      expect(t.addDependency).toHaveBeenCalledWith(
        join(root, 'src', 'tokens.ts'),
      )
      const resolveModule = setModuleResolverSpy.mock.calls[0][0] as (
        specifier: string,
        importer: string,
      ) => { path: string } | undefined
      expect(resolveModule('./loader.test', import.meta.path)?.path).toBe(
        nodePath.relative(root, import.meta.path).replaceAll('\\', '/'),
      )
    } finally {
      setModuleResolverSpy.mockRestore()
    }
  })

  it('resolves the imports of root-relative ids under the project root when started from a parent directory', async () => {
    // A monorepo tool starts the build from the workspace root, so the
    // working directory is a parent of the project webpack builds
    const root = mkdtempSync(join(tmpdir(), 'devup-ui-loader-root-'))
    const setModuleResolverSpy = spyOn(
      wasm,
      'setModuleResolver',
    ).mockReturnValue(undefined)
    try {
      mkdirSync(join(root, 'src'), { recursive: true })
      writeFileSync(
        join(root, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: { paths: { '@root-fixture/*': ['./src/*'] } },
        }),
      )
      writeFileSync(join(root, 'src', 'tokens.ts'), 'export const a = 1')
      codeExtractSpy.mockReturnValue(createCodeExtractResult())
      const callback = mock()
      devupUILoader.bind(
        createLoaderContext(
          { package: 'package', root, cssDir: join(root, 'df'), watch: false },
          callback,
          join(root, 'src', 'App.tsx'),
        ),
      )(Buffer.from('code'), 'App.tsx')
      await waitFor(() => expect(callback).toHaveBeenCalled())
      expect(codeExtractSpy.mock.calls[0]?.[0]).toBe('src/App.tsx')
      const resolveModule = setModuleResolverSpy.mock.calls[0][0] as (
        specifier: string,
        importer: string,
      ) => { path: string; code: string } | undefined
      // The engine passes the importer under the id it extracted it as
      for (const specifier of ['./tokens', '@root-fixture/tokens'])
        expect(resolveModule(specifier, 'src/App.tsx')).toEqual({
          path: 'src/tokens.ts',
          code: 'export const a = 1',
        })
    } finally {
      setModuleResolverSpy.mockRestore()
      rmSync(root, { recursive: true, force: true })
    }
  })

  it.each(
    createTestMatrix({
      updatedBaseStyle: [true, false],
      rspack: [true, false],
    }),
  )('should extract code with css', async (options) => {
    const _compiler = {
      __DEVUP_CACHE: '',
      options: { resolve: {} },
    }
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        sheetFile: 'sheetFile',
        classMapFile: 'classMapFile',
        fileMapFile: 'fileMapFile',
        watch: true,
        rspack: options.rspack,
        singleCss: true,
      },
      asyncCallback,
      'index.tsx',
      { _compiler },
    )
    exportSheetSpy.mockReturnValue('sheet')
    exportClassMapSpy.mockReturnValue('classMap')
    exportFileMapSpy.mockReturnValue('fileMap')
    getCssSpy.mockReturnValue('css')
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: 'css',
        map: '{"version":3,"names":[],"sources":["index.tsx"],"mappings":"AAAA"}',
        cssFile: 'cssFile',
        updatedBaseStyle: options.updatedBaseStyle,
      }),
    )
    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')

    expect(t.async).toHaveBeenCalled()
    expect(codeExtractSpy).toHaveBeenCalledWith(
      'index.tsx',
      'code',
      'package',
      './cssFile',
      true,
      false,
      true,
      {},
    )
    if (options.updatedBaseStyle) {
      expect(writeFileSpy).toHaveBeenCalledWith(
        join('cssFile', 'devup-ui.css'),
        'css',
        'utf-8',
      )
    } else {
      expect(writeFileSpy).not.toHaveBeenCalledWith(
        join('cssFile', 'devup-ui.css'),
        'css',
        'utf-8',
      )
    }
    await waitFor(() => {
      expect(asyncCallback).toHaveBeenCalledWith(null, 'code', {
        version: 3,
        names: [],
        sources: ['index.tsx'],
        mappings: 'AAAA',
      })
      // Rspack touches the stylesheet; webpack writes it when missing
      expect(writeFileSpy).toHaveBeenCalledWith(
        join('cssFile', 'cssFile'),
        options.rspack ? '/* cssFile 0 */' : '/* cssFile */',
      )
      expect(writeFileSpy).toHaveBeenCalledWith('sheetFile', 'sheet')
      expect(writeFileSpy).toHaveBeenCalledWith('classMapFile', 'classMap')
      expect(writeFileSpy).toHaveBeenCalledWith('fileMapFile', 'fileMap')
    })
    // Only Rspack's modules depend on the state files
    for (const file of ['sheetFile', 'classMapFile', 'fileMapFile'])
      if (options.rspack) expect(t.addDependency).toHaveBeenCalledWith(file)
      else expect(t.addDependency).not.toHaveBeenCalledWith(file)
  })

  it('leaves a stylesheet file that exists alone in a webpack watch', async () => {
    // Given a stylesheet file an earlier extraction wrote
    const dir = mkdtempSync(join(tmpdir(), 'devup-loader-sheet-'))
    try {
      writeFileSync(join(dir, 'devup-ui-0.css'), '/* devup-ui-0.css */')
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({ code: 'code', cssFile: 'devup-ui-0.css' }),
      )
      const callback = mock()
      // When a webpack watch extracts into it again
      devupUILoader.bind(
        createLoaderContext(
          {
            package: 'package',
            cssDir: dir,
            sheetFile: join(dir, 'sheet.json'),
            classMapFile: join(dir, 'classMap.json'),
            fileMapFile: join(dir, 'fileMap.json'),
            watch: true,
            singleCss: false,
          },
          callback,
        ),
      )(Buffer.from('code'), 'index.tsx')
      await waitFor(() => expect(callback).toHaveBeenCalled())
      // Then the file is not written: its watcher would compile again
      expect(writeFileSpy).not.toHaveBeenCalledWith(
        join(dir, 'devup-ui-0.css'),
        expect.anything(),
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('does not rewrite a state file with what it already holds', async () => {
    // Given state files this process wrote
    const dir = mkdtempSync(join(tmpdir(), 'devup-loader-state-'))
    try {
      const files = {
        sheetFile: join(dir, 'sheet.json'),
        classMapFile: join(dir, 'classMap.json'),
        fileMapFile: join(dir, 'fileMap.json'),
      }
      for (const file of Object.values(files)) writeFileSync(file, '')
      exportSheetSpy.mockReturnValue('sheet')
      exportClassMapSpy.mockReturnValue('classMap')
      exportFileMapSpy.mockReturnValue('fileMap')
      codeExtractSpy.mockImplementation(() =>
        createCodeExtractResult({ code: 'code', cssFile: 'devup-ui-0.css' }),
      )
      const load = async () => {
        const asyncCallback = mock()
        const t = createLoaderContext(
          {
            package: 'package',
            cssDir: dir,
            ...files,
            watch: true,
            rspack: true,
            singleCss: false,
          },
          asyncCallback,
        )
        devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')
        await waitFor(() => expect(asyncCallback).toHaveBeenCalled())
      }
      await load()
      expect(writeFileSpy).toHaveBeenCalledWith(files.sheetFile, 'sheet')
      writeFileSpy.mockClear()
      // When a module compiles again to the same state
      await load()
      // Then only its stylesheet is touched, which reloads it
      const written = writeFileSpy.mock.calls.map(([path]) => path)
      expect(written).toEqual([join(dir, 'devup-ui-0.css')])
      // And a state that changes is written
      exportSheetSpy.mockReturnValue('changed')
      writeFileSpy.mockClear()
      await load()
      expect(writeFileSpy).toHaveBeenCalledWith(files.sheetFile, 'changed')
      expect(writeFileSpy).not.toHaveBeenCalledWith(
        files.classMapFile,
        'classMap',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('should extract code without css', async () => {
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: undefined,
        map: undefined,
        cssFile: undefined,
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')

    expect(t.async).toHaveBeenCalled()
    expect(codeExtractSpy).toHaveBeenCalledWith(
      'index.tsx',
      'code',
      'package',
      './cssFile',
      true,
      false,
      true,
      {},
    )
    await waitFor(() => {
      expect(asyncCallback).toHaveBeenCalledWith(null, 'code', null)
    })
    expect(writeFileSpy).not.toHaveBeenCalledWith('cssFile', 'css', {
      encoding: 'utf-8',
    })
  })

  it('extracts a file that reaches Devup UI only through a project module', async () => {
    const source = `import { Box } from './ui'
export const a = <Box bg="red" />`
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: undefined,
        map: undefined,
        cssFile: undefined,
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from(source), 'index.tsx')

    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
    await waitFor(() => {
      expect(asyncCallback).toHaveBeenCalledWith(
        null,
        '<div className="a" />',
        null,
      )
    })
  })

  it('extracts a file that only the Emotion css prop compiles (pragma, no Devup UI import)', async () => {
    const source = `/** @jsxImportSource @emotion/react */
export const a = <div css={{ color: 'red' }} />`
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: '<div className="a" />',
        css: undefined,
        map: undefined,
        cssFile: undefined,
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from(source), 'index.tsx')

    expect(codeExtractSpy.mock.calls.at(-1)?.[1]).toBe(source)
    await waitFor(() => {
      expect(asyncCallback).toHaveBeenCalledWith(
        null,
        '<div className="a" />',
        null,
      )
    })
  })

  it('should handle error', async () => {
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
    )
    codeExtractSpy.mockImplementation(() => {
      throw new Error('error')
    })
    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')

    expect(t.async).toHaveBeenCalled()
    expect(asyncCallback).toHaveBeenCalledWith(new Error('error'))
  })

  it('should propagate css write failures', async () => {
    const asyncCallback = mock()
    const writeError = new Error('write failed')
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        sheetFile: 'sheetFile',
        classMapFile: 'classMapFile',
        fileMapFile: 'fileMapFile',
        watch: true,
        singleCss: true,
      },
      asyncCallback,
    )
    writeFileSpy.mockRejectedValueOnce(writeError)
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: 'css',
        map: '{}',
        cssFile: 'cssFile',
        updatedBaseStyle: false,
      }),
    )

    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')

    await waitFor(() => {
      expect(asyncCallback).toHaveBeenCalledWith(writeError)
    })
    expect(asyncCallback).not.toHaveBeenCalledWith(null, 'code', {})
  })

  it.each([
    ['src/A.css.ts', 'src/B.css.ts'],
    ['src/B.css.ts', 'src/A.css.ts'],
  ])(
    'keeps the collapsed bucket sentinel identical for %s then %s',
    async (first, second) => {
      codeExtractSpy.mockReturnValue(
        createCodeExtractResult({
          code: 'code',
          css: '.shared{color:red}',
          cssFile: '../devup-ui-23.css',
        }),
      )
      const cssDir = 'sentinel-css'
      for (const resourcePath of [first, second]) {
        const callback = mock()
        const context = createLoaderContext(
          {
            package: 'package',
            cssDir,
            watch: true,
            rspack: true,
            singleCss: false,
            sheetFile: 'sheet.json',
            classMapFile: 'class-map.json',
            fileMapFile: 'file-map.json',
          },
          callback,
          resourcePath,
        )
        devupUILoader.call(context, Buffer.from('same final source'), undefined)
        await waitFor(() =>
          expect(callback).toHaveBeenCalledWith(null, 'code', null),
        )
      }
      const writes = writeFileSpy.mock.calls.filter(
        ([path]) => path === join(cssDir, 'devup-ui-23.css'),
      )
      expect(writes.at(-1)?.[1]).toBe('/* devup-ui-23.css 0 */')
    },
  )

  it('should load with date now on watch', async () => {
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: true,
        singleCss: true,
      },
      asyncCallback,
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: 'css',
        map: undefined,
        cssFile: 'cssFile',
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')

    expect(t.async).toHaveBeenCalled()
    expect(codeExtractSpy).toHaveBeenCalledWith(
      'index.tsx',
      'code',
      'package',
      './cssFile',
      true,
      false,
      true,
      {},
    )
  })

  it('should load with nowatch', async () => {
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: './foo',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
      './foo/index.tsx',
    )
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: 'css',
        map: undefined,
        cssFile: 'cssFile',
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from('code'), '/foo/index.tsx')
  })
  it('should load with theme', async () => {
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'cssFile',
        watch: false,
        singleCss: true,
        theme: {
          colors: {
            primary: '#000',
          },
        },
      },
      asyncCallback,
    )
    registerThemeSpy.mockReturnValueOnce(undefined)
    codeExtractSpy.mockReturnValue(
      createCodeExtractResult({
        code: 'code',
        css: 'css',
        map: undefined,
        cssFile: 'cssFile',
        updatedBaseStyle: false,
      }),
    )
    devupUILoader.bind(t)(Buffer.from('code'), 'index.tsx')
  })

  it('posix-normalizes the extraction filename (Windows path safety)', () => {
    // Simulate Windows: force path.relative to emit backslashes. The loader
    // MUST normalize to forward slashes so the engine bucket key matches the
    // canonical map / FILE_ROUTES (built posix by plugin-utils).
    const relativeSpy = spyOn(nodePath, 'relative').mockImplementation(
      (from: string, to: string) =>
        (
          nodePath as { posix: { relative: (a: string, b: string) => string } }
        ).posix
          .relative(from, to)
          .replaceAll('/', '\\'),
    )
    const asyncCallback = mock()
    const t = createLoaderContext(
      {
        package: 'package',
        cssDir: 'df/devup-ui',
        sheetFile: 's',
        classMapFile: 'c',
        fileMapFile: 'f',
        watch: false,
        singleCss: true,
      },
      asyncCallback,
      'src/Card.tsx',
    )
    try {
      devupUILoader.bind(t)(Buffer.from('code'), 'src/Card.tsx')
      const filenameArg = codeExtractSpy.mock.calls[0]?.[0] as string
      expect(filenameArg).not.toContain('\\')
    } finally {
      relativeSpy.mockRestore()
    }
  })
})

describe('component-selector markers', () => {
  const options = {
    package: 'package',
    cssDir: 'df/devup-ui',
    sheetFile: 's',
    classMapFile: 'c',
    fileMapFile: 'f',
    watch: false,
    singleCss: true,
  }
  let root: string
  beforeEach(() => {
    resetMarkerProcessState()
    root = mkdtempSync(join(tmpdir(), 'devup-loader-markers-'))
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  async function load(
    file: string,
    output: Partial<CodeExtractResult>,
    context: Record<string, unknown>,
  ) {
    const callback = mock()
    codeExtractSpy.mockReturnValue(createCodeExtractResult(output))
    const t = createLoaderContext(
      { ...options, root },
      callback,
      join(root, file),
      context,
    )
    devupUILoader.bind(t)(Buffer.from('source'), join(root, file))
    await waitFor(() => expect(callback).toHaveBeenCalled())
  }

  it('reports what each module gives and selects to the build ledger', async () => {
    // Given
    const compiler = { __DEVUP_CACHE: '', options: { resolve: {} } }
    const ledger = new ComponentMarkerLedger()
    registerMarkerLedger(compiler, ledger)
    ledger.scanned([], ['src/A.tsx'])
    writeFileSync(join(root, 'disk.tsx'), 'source')
    writeFileSync(join(root, 'compiled.tsx'), 'other')
    const cached = { buildInfo: {} as Record<string, unknown> }
    // When
    await load(
      'src/A.tsx',
      { givenMarkers: ['a--a'] },
      { _compiler: compiler, _module: cached },
    )
    await load(
      'ctx.tsx',
      { selectedMarkers: ['a--b'] },
      {
        _compiler: { root: compiler, options: { resolve: {} } },
        _module: {},
        _compilation: {
          moduleGraph: {
            getIncomingConnections: () => [
              { dependency: null },
              { dependency: { type: 'require.context' } },
            ],
          },
        },
      },
    )
    await load(
      'disk.tsx',
      { selectedMarkers: ['a--c'] },
      {
        _compiler: compiler,
        _module: {},
        _compilation: {
          moduleGraph: {
            getIncomingConnections: () => [{ dependency: { type: 'esm' } }],
          },
        },
      },
    )
    await load(
      'compiled.tsx',
      { selectedMarkers: ['a--d'] },
      {
        _compiler: compiler,
      },
    )
    await load(
      'gone.tsx',
      { selectedMarkers: ['a--e'] },
      {
        _compiler: compiler,
      },
    )
    // Then
    expect(ledger.recorded('src/A.tsx')).toBe(true)
    expect(cached.buildInfo['devupComponentMarkers']).toEqual({
      id: 'src/A.tsx',
      input: '',
      givenMarkers: ['a--a'],
      selectedMarkers: [],
      cause: undefined,
    })
    expect(ledger.plan()).toEqual({
      keep: {
        kind: 'unscanned',
        modules: [
          { id: 'compiled.tsx', cause: 'compiled-source', markers: ['a--d'] },
          { id: 'ctx.tsx', cause: 'context-module', markers: ['a--b'] },
          { id: 'disk.tsx', cause: 'outside-scan', markers: ['a--c'] },
          { id: 'gone.tsx', cause: 'virtual-module', markers: ['a--e'] },
        ],
      },
    })
  })
})

describe('outputs the warm-up extracted', () => {
  const options = {
    package: 'package',
    cssDir: 'df/devup-ui',
    sheetFile: 's',
    classMapFile: 'c',
    fileMapFile: 'f',
    singleCss: false,
    importAliases: {},
  }
  let root: string
  // Other suites leave builds of their own running in this process
  let ownership: ReturnType<typeof spyOn>
  beforeEach(() => {
    resetMarkerProcessState()
    root = mkdtempSync(join(tmpdir(), 'devup-loader-warmed-'))
    ownership = spyOn(pluginUtils, 'getBuildOwnership').mockReturnValue({
      running: 1,
    } as ReturnType<typeof pluginUtils.getBuildOwnership>)
  })
  afterEach(() => {
    ownership.mockRestore()
    warmedOutputs(wasm).clear()
    rmSync(root, { recursive: true, force: true })
  })

  /** Warm `src/A.tsx` up the way the plugin does for `options` */
  function warm(overrides: Partial<WarmedOutput> = {}) {
    warmedOutputs(wasm).set('src/A.tsx', {
      source: 'source',
      key: extractionKey(
        options.package,
        './../df/devup-ui',
        options.singleCss,
        options.importAliases,
        root,
        ['import'],
      ),
      code: 'warmed code',
      map: '{"version":3}',
      cssFile: 'devup-ui-7.css',
      dependencies: ['src/tokens.ts'],
      givenMarkers: ['a--a'],
      selectedMarkers: ['a--b'],
      ...overrides,
    })
  }

  async function load(watch = false, compiler?: object, sourceMap = true) {
    const callback = mock()
    const t = createLoaderContext(
      { ...options, cssDir: join(root, options.cssDir), root, watch },
      callback,
      join(root, 'src', 'A.tsx'),
      {
        _compiler: compiler ?? {
          __DEVUP_CACHE: '',
          options: { resolve: { conditionNames: ['import'] } },
        },
        sourceMap,
      },
    )
    devupUILoader.bind(t)(Buffer.from('source'), join(root, 'src', 'A.tsx'))
    await waitFor(() => expect(callback).toHaveBeenCalled())
    return { callback, t }
  }

  it('passes the output on without extracting the file again', async () => {
    // Given: the warm-up extracted the same source with the same inputs
    warm()
    getCssSpy.mockReturnValue('bucket css')
    const ledger = new ComponentMarkerLedger()
    const compiler = {
      __DEVUP_CACHE: '',
      options: { resolve: { conditionNames: ['import'] } },
    }
    registerMarkerLedger(compiler, ledger)
    // When
    const { callback, t } = await load(false, compiler)
    // Then: the stylesheet is written as the engine holds it now
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledWith(null, 'warmed code', {
      version: 3,
    })
    expect(t.addDependency).toHaveBeenCalledWith(join(root, 'src', 'tokens.ts'))
    expect(getCssSpy).toHaveBeenCalledWith(7, true)
    expect(writeFileSpy).toHaveBeenCalledWith(
      join(root, options.cssDir, 'devup-ui-7.css'),
      'bucket css',
    )
    expect(writeFileSpy).toHaveBeenCalledTimes(1)
    expect(ledger.recorded('src/A.tsx')).toBe(true)
  })

  it('passes an output without a stylesheet on as it is', async () => {
    warm({ cssFile: undefined, map: undefined })
    const { callback } = await load()
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(getCssSpy).not.toHaveBeenCalled()
    expect(writeFileSpy).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledWith(null, 'warmed code', null)
  })

  it('extracts a source, inputs or watch mode the warm-up did not see', async () => {
    codeExtractSpy.mockReturnValue(createCodeExtractResult({ code: 'fresh' }))
    for (const [overrides, watch] of [
      [{ source: 'older source' }, false],
      [{ key: 'other inputs' }, false],
      [{}, true],
    ] as const) {
      warm(overrides)
      codeExtractSpy.mockClear()
      const { callback } = await load(watch)
      expect(codeExtractSpy).toHaveBeenCalledTimes(1)
      expect(callback).toHaveBeenCalledWith(null, 'fresh', null)
    }
  })

  it('extracts while another build shares the engine', async () => {
    // Given: a second build may have extracted the file since the warm-up
    warm()
    codeExtractSpy.mockReturnValue(createCodeExtractResult({ code: 'fresh' }))
    ownership.mockReturnValue({
      running: 2,
    } as ReturnType<typeof pluginUtils.getBuildOwnership>)
    const { callback } = await load()
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)
    expect(callback).toHaveBeenCalledWith(null, 'fresh', null)
  })

  it('passes the warmed output on without its map when webpack asks for none', async () => {
    warm()
    const { callback } = await load(false, undefined, false)
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledWith(null, 'warmed code', null)
  })

  it('extracts without a source map when webpack asks for none', async () => {
    // Given: a file the warm-up did not extract with these inputs
    warm()
    const withoutMap = spyOn(
      wasm,
      'codeExtractWithoutSourceMap',
    ).mockReturnValue(createCodeExtractResult({ code: 'no map' }))
    try {
      const callback = mock()
      const t = createLoaderContext(
        { ...options, cssDir: join(root, options.cssDir), root },
        callback,
        join(root, 'src', 'A.tsx'),
        { sourceMap: false },
      )
      // When
      devupUILoader.bind(t)(Buffer.from('source'), undefined)
      await waitFor(() => expect(callback).toHaveBeenCalled())
      // Then
      expect(codeExtractSpy).not.toHaveBeenCalled()
      expect(withoutMap).toHaveBeenCalledTimes(1)
      expect(callback).toHaveBeenCalledWith(null, 'no map', null)
    } finally {
      withoutMap.mockRestore()
    }
  })
})
