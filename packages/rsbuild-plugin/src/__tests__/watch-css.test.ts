import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, expect, it, mock } from 'bun:test'

import { DevupUI } from '../plugin'

// A stylesheet module Rspack kept from an earlier compilation of `rsbuild dev`
// is built again in the compilation of the edit that changed its styles,
// driven through the hooks Rspack calls with the real compiler

type Setup = Parameters<ReturnType<typeof DevupUI>['setup']>[0]
type Transform = (context: {
  code: string
  resourcePath: string
  environment: { name: string }
  addDependency: (path: string) => void
  addMissingDependency: (path: string) => void
}) => unknown
interface Module {
  resource?: string
}
interface Compilation {
  modules: Module[]
  rebuildModule(
    module: Module,
    callback: (error: Error | null, module: Module | null) => void,
  ): void
}
type FinishMake = (compilation: Compilation) => Promise<void>

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rsbuild-watch-css-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(path: string, code: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), code)
}

const component = (color: string) =>
  `import { Box } from '@devup-ui/react'\nexport const A = () => <Box color="${color}" />`

async function server(action: string) {
  write('devup.json', '{}')
  write('src/A.tsx', component('red'))
  write('src/index.tsx', "import { A } from './A'\nexport const app = A")
  const transforms: { css: boolean; handler: Transform }[] = []
  const rspackConfigs: ((
    config: { plugins?: { apply(compiler: object): void }[] },
    utils: { environment: { name: string; entry: object } },
  ) => void)[] = []
  await DevupUI({
    engine: 'wasm',
    distDir: join(root, 'df'),
    cssDir: join(root, 'df', 'devup-ui'),
    devupFile: join(root, 'devup.json'),
  }).setup({
    context: { rootPath: root, action },
    onCloseBuild() {},
    modifyRspackConfig: (fn: (typeof rspackConfigs)[number]) =>
      rspackConfigs.push(fn),
    onBeforeBuild() {},
    modifyRsbuildConfig() {},
    transform: ({ test }: { test: unknown }, handler: Transform) =>
      transforms.push({ css: typeof test === 'string', handler }),
  } as unknown as Setup)
  const finishMake: FinishMake[] = []
  const hook = { tap() {} }
  const compiler = {
    options: { entry: { index: './src/index.tsx' }, context: root },
    hooks: {
      run: hook,
      invalid: hook,
      watchRun: hook,
      thisCompilation: hook,
      done: hook,
      watchClose: hook,
      finishMake: {
        tapPromise: (_: unknown, fn: FinishMake) => finishMake.push(fn),
      },
    },
    rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
  }
  const config: { plugins?: { apply(compiler: object): void }[] } = {}
  const environment = { name: 'web', entry: { index: './src/index.tsx' } }
  rspackConfigs[1]!(config, { environment })
  for (const plugin of config.plugins ?? []) plugin.apply(compiler)
  const context = (code: string, resourcePath: string) => ({
    code,
    resourcePath,
    environment,
    addDependency() {},
    addMissingDependency() {},
  })
  const source = transforms.find(({ css }) => !css)!.handler
  const css = transforms.find(({ css }) => css)!.handler
  return {
    finishMake,
    extract: (color: string) =>
      source(context(component(color), join(root, 'src', 'A.tsx'))),
    serve: (path: string) => css(context('', path)),
  }
}

it('builds a stylesheet module again when an edit changed its styles', async () => {
  // Given: the first compilation built A and its stylesheet
  const dev = await server('dev')
  expect(dev.finishMake).toHaveLength(1)
  await dev.extract('red')
  const [name] = readdirSync(join(root, 'df', 'devup-ui')).filter(
    (file) => file !== 'devup-ui.css',
  )
  const stylesheet = join(root, 'df', 'devup-ui', name!)
  const first = dev.serve(stylesheet)
  const module = { resource: stylesheet }
  const others = [{}, { resource: join(root, 'src', 'A.tsx') }]
  const rebuildModule = mock<Compilation['rebuildModule']>(
    (built, callback) => {
      dev.serve(built.resource!)
      callback(null, built)
    },
  )
  const compilation = { modules: [module, ...others], rebuildModule }
  // An unchanged stylesheet is left as it was built
  await dev.finishMake[0]!(compilation)
  expect(rebuildModule).not.toHaveBeenCalled()

  // When: an edit extracts new styles into it
  await dev.extract('blue')
  await dev.finishMake[0]!(compilation)

  // Then: it is built again, once, with them
  expect(rebuildModule).toHaveBeenCalledTimes(1)
  expect(rebuildModule.mock.calls[0]![0]).toBe(module)
  expect(dev.serve(stylesheet)).not.toBe(first)
  await dev.finishMake[0]!(compilation)
  expect(rebuildModule).toHaveBeenCalledTimes(1)

  // A failed build fails the compilation
  await dev.extract('green')
  await expect(
    dev.finishMake[0]!({
      modules: [module],
      rebuildModule: (_, callback) => callback(new Error('broken'), null),
    }),
  ).rejects.toThrow('broken')
})

it('leaves the stylesheets of a build to its additional pass', async () => {
  const build = await server('build')
  expect(build.finishMake).toHaveLength(0)
})
