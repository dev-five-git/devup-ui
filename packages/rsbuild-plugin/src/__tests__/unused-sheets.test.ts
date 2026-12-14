import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { afterEach, beforeEach, expect, it, spyOn } from 'bun:test'

import { DevupUI } from '../plugin'

// `rsbuild dev` with two environments, driven through the hooks Rspack calls:
// a per-file stylesheet no compilation depends on any more leaves `df/`, as a
// fresh start of the same sources never writes it

type Setup = Parameters<ReturnType<typeof DevupUI>['setup']>[0]
type Tap = (...args: unknown[]) => unknown
type Transform = (context: {
  code: string
  resourcePath: string
  environment: { name: string }
  addDependency: (path: string) => void
  addMissingDependency: (path: string) => void
}) => unknown

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rsbuild-unused-sheets-'))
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

async function devServer() {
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
    context: { rootPath: root, action: 'dev' },
    onCloseBuild() {},
    modifyRspackConfig: (fn: (typeof rspackConfigs)[number]) =>
      rspackConfigs.push(fn),
    onBeforeBuild() {},
    modifyRsbuildConfig() {},
    transform: ({ test }: { test: unknown }, handler: Transform) =>
      transforms.push({ css: typeof test === 'string', handler }),
  } as unknown as Setup)
  const source = transforms.find(({ css }) => !css)!.handler
  const css = transforms.find(({ css }) => css)!.handler
  const environment = (name: string) => {
    const taps = new Map<string, Tap[]>()
    const tap = (hook: string) => (_: unknown, fn: Tap) =>
      taps.set(hook, [...(taps.get(hook) ?? []), fn])
    const compiler = {
      options: { entry: { index: './src/index.tsx' }, context: root },
      hooks: Object.fromEntries(
        [
          'run',
          'invalid',
          'watchRun',
          'thisCompilation',
          'done',
          'watchClose',
          'finishMake',
        ].map((hook) => [hook, { tap: tap(hook), tapPromise: tap(hook) }]),
      ),
      rspack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
    }
    const config: { plugins?: { apply(compiler: object): void }[] } = {}
    const env = { name, entry: compiler.options.entry }
    rspackConfigs[1]!(config, { environment: env })
    for (const plugin of config.plugins ?? []) plugin.apply(compiler)
    const call = (hook: string, ...args: unknown[]) =>
      (taps.get(hook) ?? []).map((fn) => fn(...args))
    return {
      /** Starts a compilation; its finish tells whether it takes another pass */
      start() {
        const compilationTaps = new Map<string, Tap>()
        const hook = (name: string) => ({
          tap: (_: unknown, fn: Tap) => compilationTaps.set(name, fn),
        })
        call('thisCompilation', {
          hooks: {
            finishModules: hook('finishModules'),
            processAssets: hook('processAssets'),
            needAdditionalPass: hook('needAdditionalPass'),
          },
          errors: [],
        })
        return () => {
          compilationTaps.get('finishModules')!()
          return compilationTaps.get('needAdditionalPass')!()
        }
      },
      /** The compilation finished, depending on `files` */
      done: (files: string[], errors = false) =>
        call('done', {
          compilation: { fileDependencies: new Set(files) },
          hasErrors: () => errors,
        }),
      /** The compilation finished; its files throw once the next one runs */
      doneThenRunning: () =>
        call('done', {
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
        }),
      extract: (color: string) =>
        source({
          code: component(color),
          resourcePath: join(root, 'src', 'A.tsx'),
          environment: env,
          addDependency() {},
          addMissingDependency() {},
        }),
      serve: (path: string) =>
        css({
          code: '',
          resourcePath: path,
          environment: env,
          addDependency() {},
          addMissingDependency() {},
        }),
    }
  }
  return { web: environment('web'), node: environment('node') }
}

it('deletes a per-file stylesheet once no compilation of any environment depends on it', async () => {
  using _ = spyOn(utils, 'watchSourceFiles').mockReturnValue(() => {})
  const { web, node } = await devServer()
  const cssDir = join(root, 'df', 'devup-ui')
  // Given: the web compilation built A, which imports its stylesheet
  web.start()
  await web.extract('red')
  const [name] = readdirSync(cssDir).filter((file) => file !== 'devup-ui.css')
  const sheet = join(cssDir, name!)
  const a = join(root, 'src', 'A.tsx')
  web.serve(sheet)
  web.done([a])
  // A web compilation started since it was written no longer depends on it,
  // but node, which never finished one, may import it
  web.start()
  web.done([a])
  expect(existsSync(sheet)).toBe(true)
  // A failed compilation may have lost the import
  node.start()
  node.done([a], true)
  expect(existsSync(sheet)).toBe(true)
  // A compilation that depends on it keeps it
  node.done([a, sheet])
  expect(existsSync(sheet)).toBe(true)
  // One that started before it was written again may import it
  node.start()
  await web.extract('blue')
  node.done([a])
  expect(existsSync(sheet)).toBe(true)

  // When: an edit changed the styles it was served with, and no compilation
  // started since depends on it
  web.start()
  web.done([a])
  expect(existsSync(sheet)).toBe(true)
  node.start()
  node.done([a])
  // Then: it goes, and it is neither checked against the sheet nor written
  // again by another pass
  expect(existsSync(sheet)).toBe(false)
  const finish = web.start()
  expect(finish()).toBe(false)
  expect(existsSync(sheet)).toBe(false)
  expect(readdirSync(cssDir)).toEqual(['devup-ui.css'])
})

it('keeps a per-file stylesheet while the compilation of another environment runs', async () => {
  using _ = spyOn(utils, 'watchSourceFiles').mockReturnValue(() => {})
  const { web, node } = await devServer()
  const cssDir = join(root, 'df', 'devup-ui')
  web.start()
  await web.extract('red')
  const [name] = readdirSync(cssDir).filter((file) => file !== 'devup-ui.css')
  const sheet = join(cssDir, name!)
  const a = join(root, 'src', 'A.tsx')
  web.serve(sheet)
  // node finished one compilation and runs the next: what it depended on
  // cannot be read
  node.start()
  node.doneThenRunning()
  web.start()
  expect(() => web.done([a])).not.toThrow()
  expect(existsSync(sheet)).toBe(true)
  // Once it finished without the stylesheet, it goes
  node.start()
  node.done([a])
  expect(existsSync(sheet)).toBe(false)
})
