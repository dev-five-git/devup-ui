import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { afterEach, beforeEach, expect, it, spyOn } from 'bun:test'
import type { Compiler } from 'webpack'

import { DevupUIWebpackPlugin } from '../plugin'

const wasm = utils.loadCompiler('wasm')

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-webpack-replan-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(path: string, code: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), code)
}

const component = (name: string) =>
  `import { Box } from '@devup-ui/react'\nexport const ${name} = () => <Box color="red" />\n`

type Tap = (...args: unknown[]) => unknown

/** A watch of the plugin, under webpack or Rspack */
function watch(rspack: boolean) {
  const taps = new Map<string, Tap[]>()
  const hook = (name: string) => {
    const add = (_: unknown, fn: Tap) =>
      taps.set(name, [...(taps.get(name) ?? []), fn])
    return { tap: add, tapPromise: add }
  }
  const needBuild: Tap[] = []
  const compiler = {
    options: {
      context: root,
      entry: { main: { import: ['./src/main.tsx'] } },
      module: { rules: [] },
      plugins: [],
      resolve: {},
    },
    webpack: {
      DefinePlugin: class {},
      WebpackError: Error,
      Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 },
      NormalModule: {
        getCompilationHooks: () => ({
          needBuild: { tapAsync: (_: unknown, fn: Tap) => needBuild.push(fn) },
        }),
      },
      ...(rspack ? { rspackVersion: '2' } : {}),
    },
    hooks: Object.fromEntries(
      [
        'shutdown',
        'run',
        'watchRun',
        'thisCompilation',
        'done',
        'afterCompile',
        'finishMake',
      ].map((name) => [name, hook(name)]),
    ),
    modifiedFiles: undefined as Set<string> | undefined,
    removedFiles: undefined as Set<string> | undefined,
  }
  new DevupUIWebpackPlugin({ engine: 'wasm', watch: true }).apply(
    compiler as unknown as Compiler,
  )
  const run = async (modified: string[] = []) => {
    compiler.modifiedFiles = new Set(modified.map((path) => join(root, path)))
    compiler.removedFiles = new Set()
    for (const fn of taps.get('watchRun') ?? []) await fn(compiler)
  }
  const compile = () => {
    const built: Tap[] = []
    for (const fn of taps.get('thisCompilation') ?? [])
      fn({
        hooks: {
          buildModule: { tap: (_: unknown, fn: Tap) => built.push(fn) },
          finishModules: { tapPromise() {} },
        },
        errors: [],
      })
    return {
      /** Whether the plugin builds `module` again */
      needs: (module: object) => {
        let result: unknown
        for (const fn of needBuild)
          fn(module, {}, (_: unknown, value: unknown) => {
            result = value
          })
        return result === true
      },
      build: (module: object) => {
        for (const fn of built) fn(module)
      },
    }
  }
  const end = () => {
    for (const fn of taps.get('shutdown') ?? []) fn()
  }
  return { compiler, run, compile, end }
}

/** A project whose entry loads A, and B lazily: two routes, hoisting on */
function project() {
  write('devup.json', '{}')
  write('src/A.tsx', component('A'))
  write('src/B.tsx', component('B'))
  write(
    'src/main.tsx',
    "import { A } from './A'\nexport const app = A\nexport const lazy = () => import('./B')\n",
  )
}

it('tells Rspack every file changed once atom hoisting turns off', async () => {
  // Given: a watch whose entry reaches two routes
  project()
  using setAtomHoist = spyOn(wasm, 'setAtomHoist')
  const rspack = watch(true)
  await rspack.run()
  expect(setAtomHoist).toHaveBeenCalledWith(2)
  // When: the entry no longer loads B lazily
  write('src/main.tsx', "import { A } from './A'\nexport const app = A\n")
  await rspack.run(['src/main.tsx'])
  // Then: hoisting is off, and every file builds again
  expect(setAtomHoist).toHaveBeenLastCalledWith(null)
  expect(rspack.compiler.modifiedFiles).toEqual(
    new Set(
      ['src/main.tsx', 'src/A.tsx', 'src/B.tsx'].map((path) =>
        join(root, path),
      ),
    ),
  )
  // A content edit builds again only what webpack's watcher reports
  write('src/A.tsx', component('A').replace('red', 'blue'))
  await rspack.run(['src/A.tsx'])
  expect(rspack.compiler.modifiedFiles).toEqual(
    new Set([join(root, 'src/A.tsx')]),
  )
  rspack.end()
})

it('builds every module of webpack again once atom hoisting turns off, a module without a file left to webpack', async () => {
  project()
  const webpack = watch(false)
  await webpack.run()
  const before = webpack.compile()
  const a = { resource: join(root, 'src/A.tsx') }
  before.build(a)
  before.build({})
  expect(before.needs(a)).toBe(false)
  write('src/main.tsx', "import { A } from './A'\nexport const app = A\n")
  await webpack.run(['src/main.tsx'])
  const after = webpack.compile()
  expect(after.needs(a)).toBe(true)
  expect(after.needs({})).toBe(false)
  after.build(a)
  expect(after.needs(a)).toBe(false)
  webpack.end()
})

it('merges nothing and hoists nothing when the graph fails to plan again', async () => {
  project()
  const webpack = watch(false)
  await webpack.run()
  using importCanonicalMap = spyOn(wasm, 'importCanonicalMap')
  using setAtomHoist = spyOn(wasm, 'setAtomHoist')
  using _ = spyOn(utils, 'reservationGraph').mockImplementation(() => {
    throw new Error('graph failed')
  })
  using warn = spyOn(console, 'warn').mockImplementation(() => {})
  write('src/C.tsx', component('C'))
  await webpack.run()
  expect(importCanonicalMap).toHaveBeenCalledWith({})
  expect(setAtomHoist).toHaveBeenCalledWith(null)
  expect(String(warn.mock.calls[0]?.[0])).toContain('graph failed')
  webpack.end()
})
