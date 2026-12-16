import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { afterEach, beforeEach, expect, it, mock, spyOn } from 'bun:test'

import { DevupUI } from '../plugin'

// The plugin's dev server driven through the hooks Rspack calls, with the
// real compiler and a real (temporary) project

type Setup = Parameters<ReturnType<typeof DevupUI>['setup']>[0]
type Tap = (...args: unknown[]) => unknown
type Transform = (context: {
  code: string
  resourcePath: string
  environment: { name: string }
  addDependency: (path: string) => void
  addMissingDependency: (path: string) => void
}) => unknown
interface FakeCompiler {
  options: { entry: Record<string, string>; context: string }
  hooks: Record<string, { tap: (name: unknown, fn: Tap) => void }>
  rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: number } }
  modifiedFiles?: Set<string>
  watching?: { invalidate(): void }
  removedFiles?: Set<string>
}

const wasm = utils.loadCompiler('wasm')
let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rsbuild-restructure-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(path: string, code: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), code)
}

const component = (name: string, color: string) =>
  `import { Box } from '@devup-ui/react'\nexport const ${name} = () => <Box color="${color}" />`

async function devServer(action: string) {
  write('devup.json', '{}')
  write('src/A.tsx', component('A', 'red'))
  write('src/index.tsx', "import { A } from './A'\nexport const app = A")
  const transforms: { css: boolean; handler: Transform }[] = []
  const rspackConfigs: ((
    config: { plugins?: { apply(compiler: FakeCompiler): void }[] },
    utils: { environment: { name: string; entry: object } },
  ) => void)[] = []
  const api = {
    context: { rootPath: root, action },
    onCloseBuild() {},
    modifyRspackConfig: (fn: (typeof rspackConfigs)[number]) =>
      rspackConfigs.push(fn),
    onBeforeBuild() {},
    modifyRsbuildConfig() {},
    transform: ({ test }: { test: unknown }, handler: Transform) =>
      transforms.push({ css: typeof test === 'string', handler }),
  }
  await DevupUI({
    engine: 'wasm',
    distDir: join(root, 'df'),
    cssDir: join(root, 'df', 'devup-ui'),
    devupFile: join(root, 'devup.json'),
  }).setup(api as unknown as Setup)
  const taps = new Map<string, Tap[]>()
  const compiler: FakeCompiler = {
    options: { entry: { index: './src/index.tsx' }, context: root },
    hooks: Object.fromEntries(
      [
        'run',
        'invalid',
        'watchRun',
        'thisCompilation',
        'done',
        'watchClose',
      ].map((name) => [
        name,
        {
          tap: (_: unknown, fn: Tap) =>
            taps.set(name, [...(taps.get(name) ?? []), fn]),
        },
      ]),
    ),
    rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
  }
  const config: { plugins?: { apply(compiler: FakeCompiler): void }[] } = {}
  const environment = { name: 'web', entry: { index: './src/index.tsx' } }
  rspackConfigs[1]!(config, { environment })
  for (const plugin of config.plugins ?? []) plugin.apply(compiler)
  const call = (name: string, ...args: unknown[]) =>
    (taps.get(name) ?? []).map((fn) => fn(...args))
  const source = transforms.find(({ css }) => !css)!.handler
  const extract = (path: string) =>
    source({
      code: component(path.slice(4, 5), 'red'),
      resourcePath: join(root, path),
      environment,
      addDependency() {},
      addMissingDependency() {},
    })
  /** A compilation that runs its finish taps */
  const compile = () => {
    const compilationTaps = new Map<string, Tap[]>()
    call('thisCompilation', {
      hooks: Object.fromEntries(
        ['finishModules', 'processAssets', 'needAdditionalPass'].map((name) => [
          name,
          {
            tap: (_: unknown, fn: Tap) =>
              compilationTaps.set(name, [
                ...(compilationTaps.get(name) ?? []),
                fn,
              ]),
          },
        ]),
      ),
      assets: {},
      deleteAsset() {},
      errors: [],
    })
    for (const fn of compilationTaps.get('finishModules') ?? []) fn()
  }
  compiler.watching = { invalidate: mock() }
  return { compiler, call, extract, compile }
}

it('starts the engine again once the files change what it plans, and extracts every module again', async () => {
  // Given: the first compilation extracted A
  const dev = await devServer('dev')
  dev.compiler.modifiedFiles = new Set()
  dev.call('watchRun')
  await dev.extract('src/A.tsx')
  dev.compile()
  using reset = spyOn(wasm, 'resetBuildState')
  using theme = spyOn(wasm, 'registerTheme')
  // The dev server's build alone
  using _ = spyOn(utils, 'getBuildOwnership').mockReturnValue({
    running: 1,
    generation: 0,
  })
  // When: a file the entry imports is added
  write('src/C.tsx', component('C', 'blue'))
  write(
    'src/index.tsx',
    "import { A } from './A'\nimport { C } from './C'\nexport const app = [A, C]",
  )
  dev.compiler.modifiedFiles = new Set([join(root, 'src', 'index.tsx')])
  dev.call('watchRun')
  // Then: set up again as at the start, and A builds again
  expect(reset).toHaveBeenCalledTimes(1)
  expect(theme).toHaveBeenCalledWith({})
  expect(dev.compiler.modifiedFiles).toEqual(
    new Set([join(root, 'src', 'index.tsx'), join(root, 'src', 'A.tsx')]),
  )
  // A deleted module is not built again; a content edit keeps the engine
  await dev.extract('src/C.tsx')
  rmSync(join(root, 'src', 'C.tsx'))
  write('src/index.tsx', "import { A } from './A'\nexport const app = A")
  dev.compiler.modifiedFiles = undefined
  dev.call('watchRun')
  expect(reset).toHaveBeenCalledTimes(2)
  expect(dev.compiler.modifiedFiles).toEqual(
    new Set([join(root, 'src', 'A.tsx')]),
  )
  write('src/A.tsx', component('A', 'teal'))
  dev.compiler.modifiedFiles = new Set([join(root, 'src', 'A.tsx')])
  dev.call('watchRun')
  expect(reset).toHaveBeenCalledTimes(2)
  // A module that no longer extracts is left to its transform
  write(
    'src/A.tsx',
    "import { Box } from '@devup-ui/react'\nexport const A = () => <Box",
  )
  write('src/E.tsx', component('E', 'blue'))
  write(
    'src/index.tsx',
    "import { A } from './A'\nimport { E } from './E'\nexport const app = [A, E]",
  )
  dev.compiler.modifiedFiles = new Set()
  expect(() => dev.call('watchRun')).not.toThrow()
  expect(reset).toHaveBeenCalledTimes(3)
})

it('leaves the engine of a build, or one another build shares, as it is', async () => {
  for (const shared of [false, true]) {
    const dev = await devServer(shared ? 'dev' : 'build')
    dev.call('watchRun')
    dev.compile()
    using reset = spyOn(wasm, 'resetBuildState')
    using _ = spyOn(utils, 'getBuildOwnership').mockReturnValue({
      running: shared ? 2 : 1,
      generation: 0,
    })
    write(`src/N${shared}.tsx`, component('N', 'blue'))
    dev.call('watchRun')
    expect(reset).not.toHaveBeenCalled()
  }
})

it('compiles again when a source file no compilation depends on comes or goes', async () => {
  const stop = mock()
  let report: ((paths: ReadonlySet<string>) => void) | undefined
  using watchSources = spyOn(utils, 'watchSourceFiles').mockImplementation(
    (_roots, onChange) => {
      report = onChange
      return stop
    },
  )
  const dev = await devServer('dev')
  const done = () =>
    dev.call('done', {
      compilation: {
        fileDependencies: new Set([join(root, 'src', 'A.tsx')]),
      },
      hasErrors: () => false,
    })
  done()
  done()
  expect(watchSources).toHaveBeenCalledTimes(1)
  report?.(new Set([join(root, 'src', 'A.tsx')]))
  expect(dev.compiler.watching?.invalidate).not.toHaveBeenCalled()
  report?.(new Set([join(root, 'src', 'Z.tsx')]))
  expect(dev.compiler.watching?.invalidate).toHaveBeenCalledTimes(1)
  dev.call('watchClose')
  dev.call('watchClose')
  expect(stop).toHaveBeenCalledTimes(1)
})

it('compiles again when a source file comes or goes while the next compilation runs', async () => {
  let report: ((paths: ReadonlySet<string>) => void) | undefined
  using _ = spyOn(utils, 'watchSourceFiles').mockImplementation(
    (_roots, onChange) => {
      report = onChange
      return () => {}
    },
  )
  const dev = await devServer('dev')
  // Rspack refuses to read the files a compilation depended on while the
  // next compilation of its compiler holds them
  dev.call('done', {
    compilation: {
      fileDependencies: {
        has() {
          throw new Error(
            'Compilation dependencies are not available while a compilation pass is holding the module graph artifact',
          )
        },
      },
    },
    hasErrors: () => false,
  })
  expect(() => report?.(new Set([join(root, 'src', 'A.tsx')]))).not.toThrow()
  expect(dev.compiler.watching?.invalidate).toHaveBeenCalledTimes(1)
})
