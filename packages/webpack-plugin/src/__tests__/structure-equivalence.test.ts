import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it } from 'bun:test'
import type { Compiler } from 'webpack'

import { DevupUIWebpackPlugin } from '../plugin'

const wasm = utils.loadCompiler('wasm')
const PKG = '@devup-ui/react'

/** A small deterministic random source, so a failing sequence replays */
function random(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  return {
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
  }
}

const COLORS = ['red', 'blue', 'green', '$primary', '#123', 'teal']
const SIZES = [1, 2, 3, 4, 7, 12, '13px', '2rem']

type Files = Map<string, string>
type Rand = ReturnType<typeof random>

/** A component importing some of `others`, statically or lazily */
function component(name: string, others: string[], rand: Rand): string {
  const imports = [`import { Box, css } from '${PKG}'`]
  const used: string[] = []
  for (const other of others)
    switch (rand.int(4)) {
      case 0:
        imports.push(`import { ${other} } from './${other}'`)
        used.push(`<${other} />`)
        break
      case 1:
        imports.push(`const Lazy${other} = () => import('./${other}')`)
        break
    }
  const props = [
    `bg="${rand.pick(COLORS)}"`,
    `p={${JSON.stringify(rand.pick(SIZES))}}`,
    ...(rand.int(2) ? ['w="$gapX"'] : []),
    ...(rand.int(3) === 0
      ? [`className={css({ m: ${JSON.stringify(rand.pick(SIZES))} })}`]
      : []),
  ]
  return `${imports.join('\n')}\nexport function ${name}() {\n  return <Box ${props.join(' ')}>${used.join('')}</Box>\n}\n`
}

const names = (files: Files) =>
  [...files.keys()]
    .map((path) => /^src\/([A-Z]\w*)\.tsx$/.exec(path)?.[1])
    .filter((name): name is string => name !== undefined)

function initialFiles(rand: Rand): Files {
  const files: Files = new Map()
  const all = ['A', 'B', 'C', 'D', 'E']
  for (const name of all)
    files.set(
      `src/${name}.tsx`,
      component(
        name,
        all.filter((other) => other > name),
        rand,
      ),
    )
  files.set(
    'src/main.tsx',
    `import { A } from './A'\nimport { B } from './B'\nexport const App = [A, B]\nexport const lazy = () => import('./C')\n`,
  )
  return files
}

type Step = {
  readonly kind: string
  /** Files to write, or `null` to delete */
  readonly writes: ReadonlyMap<string, string | null>
}

/** The edits a developer makes, one per step: content and structural ones */
function plan(seed: number, steps: number): { files: Files; steps: Step[] } {
  const rand = random(seed)
  const files = initialFiles(rand)
  const initial = new Map(files)
  const list: Step[] = []
  let added = 0
  for (let index = 0; index < steps; index++) {
    const present = names(files)
    const writes = new Map<string, string | null>()
    const kind = rand.pick([
      'style',
      'style',
      'style',
      'imports',
      'imports',
      'add',
      'orphan',
      'remove',
      'rename',
      'entry',
    ] as const)
    const target = rand.pick(present)
    const others = (name: string) => present.filter((other) => other !== name)
    switch (kind) {
      case 'style':
        writes.set(
          `src/${target}.tsx`,
          files
            .get(`src/${target}.tsx`)!
            .replace(/bg="[^"]*"/, `bg="${rand.pick(COLORS)}"`),
        )
        break
      case 'imports':
        writes.set(`src/${target}.tsx`, component(target, others(target), rand))
        break
      case 'add': {
        // Imported by one or two files
        const name = `N${added++}`
        writes.set(`src/${name}.tsx`, component(name, [], rand))
        for (const importer of new Set([target, rand.pick(present)]))
          writes.set(
            `src/${importer}.tsx`,
            `import { ${name} } from './${name}'\nexport const use${name} = ${name}\n${writes.get(`src/${importer}.tsx`) ?? files.get(`src/${importer}.tsx`)!}`,
          )
        break
      }
      case 'orphan':
        writes.set(`src/O${added++}.tsx`, component('O', [], rand))
        break
      case 'remove':
        if (present.length > 3) writes.set(`src/${target}.tsx`, null)
        break
      case 'rename':
        writes.set(`src/${target}.tsx`, null)
        writes.set(
          `src/R${added++}.tsx`,
          files.get(`src/${target}.tsx`)!.replace(/function \w+/, 'function R'),
        )
        break
      case 'entry':
        // The entry loads other components, now or lazily
        writes.set(
          'src/main.tsx',
          `${present
            .filter(() => rand.int(2))
            .map((name) =>
              rand.int(2)
                ? `import { ${name} } from './${name}'\nexport const use${name} = ${name}`
                : `export const lazy${name} = () => import('./${name}')`,
            )
            .join('\n')}\nexport const App = 1\n`,
        )
        break
    }
    for (const [path, code] of writes)
      if (code === null) files.delete(path)
      else files.set(path, code)
    list.push({ kind, writes })
  }
  return { files: initial, steps: list }
}

const THEME = {
  theme: {
    colors: { default: { primary: 'red' } },
    length: { default: { gapX: ['1px', null, '3px'] } },
  },
}

type Tap = (...args: never[]) => unknown

/**
 * A webpack compiler running the plugin in watch mode: its watch runs, and
 * compilations whose modules the test builds as webpack would
 */
function watchCompiler(root: string) {
  const taps = new Map<string, Tap[]>()
  const hook = (name: string) => {
    const add = (_: unknown, fn: Tap) =>
      taps.set(name, [...(taps.get(name) ?? []), fn])
    return { tap: add, tapPromise: add, tapAsync: add }
  }
  const needBuild: ((
    module: object,
    context: object,
    callback: (error?: null, build?: boolean) => void,
  ) => void)[] = []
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
          needBuild: {
            tapAsync: (_: unknown, fn: (typeof needBuild)[0]) =>
              needBuild.push(fn),
          },
        }),
      },
    },
    hooks: Object.fromEntries(
      [
        'shutdown',
        'run',
        'watchRun',
        'thisCompilation',
        'done',
        'afterCompile',
        'afterDone',
        'failed',
        'watchClose',
      ].map((name) => [name, hook(name)]),
    ),
    modifiedFiles: undefined as Set<string> | undefined,
    removedFiles: undefined as Set<string> | undefined,
  }
  const call = async (name: string, ...args: unknown[]) => {
    for (const fn of taps.get(name) ?? [])
      await (fn as (...args: unknown[]) => unknown)(...args)
  }
  return {
    compiler,
    /** A watch run, then a compilation: which of `loaded` must build again */
    async run(modified: Set<string>, removed: Set<string>, loaded: string[]) {
      compiler.modifiedFiles = modified
      compiler.removedFiles = removed
      await call('watchRun', compiler)
      needBuild.length = 0
      const built: Tap[] = []
      await call('thisCompilation', {
        hooks: {
          buildModule: { tap: (_: unknown, fn: Tap) => built.push(fn) },
          finishModules: { tapPromise() {} },
        },
        errors: [],
      })
      const build: string[] = []
      for (const path of loaded) {
        const module = { resource: path }
        let forced = false
        for (const fn of needBuild)
          fn(module, {}, (_, value) => {
            forced ||= value === true
          })
        if (forced || modified.has(path)) {
          build.push(path)
          for (const fn of built) (fn as (module: object) => void)(module)
        }
      }
      return build
    },
    end: () => call('shutdown'),
  }
}

/**
 * Replay the steps on a watch, then after every step start a fresh watch
 * over the same sources and the compiler state the watch persisted, and
 * build every module the entry reaches: both must hold the same state.
 */
async function replay(
  seed: number,
  steps: number,
  options: { singleCss: boolean; debug: boolean },
) {
  const { files, steps: edits } = plan(seed, steps)
  const root = mkdtempSync(join(tmpdir(), 'devup-webpack-structure-'))
  const write = (path: string, code: string | null) => {
    const file = join(root, path)
    if (code === null) return rmSync(file)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, code)
  }
  /** The modules the entry reaches, which the compilation holds */
  const reached = () =>
    utils.computeReachableFiles({
      srcDir: join(root, 'src'),
      entries: [join(root, 'src/main.tsx')],
    })
  const extract = (paths: Iterable<string>) => {
    wasm.setModuleResolver(
      utils.createModuleResolver({
        cwd: root,
        toId: (path) => relative(root, path).replaceAll('\\', '/'),
      }),
    )
    for (const path of [...paths].sort()) {
      const cssDir = relative(
        dirname(path),
        join(root, 'df', 'devup-ui'),
      ).replaceAll('\\', '/')
      try {
        wasm
          .codeExtract(
            relative(root, path).replaceAll('\\', '/'),
            utils.readSource(path),
            PKG,
            cssDir.startsWith('./') ? cssDir : `./${cssDir}`,
            options.singleCss,
            false,
            true,
            {},
          )
          .free()
      } catch {
        // The loader reports the error of a file it cannot extract
      }
    }
  }
  const snapshot = () =>
    [
      wasm.exportClassMap(),
      wasm.exportFileMap(),
      wasm.exportSheet(),
      wasm.exportCanonicalMap(),
    ].join('\n')
  const start = (cwd: string) => {
    const watch = watchCompiler(cwd)
    new DevupUIWebpackPlugin({
      engine: 'wasm',
      watch: true,
      package: PKG,
      ...options,
    }).apply(watch.compiler as unknown as Compiler)
    return watch
  }
  wasm.resetStateForTesting()
  const liveSession = wasm.createSession()
  wasm.selectSession(liveSession)
  let moved = 0
  try {
    for (const [path, code] of files) write(path, code)
    write('devup.json', JSON.stringify(THEME))
    const live = start(root)
    let loaded = reached()
    await live.run(new Set(loaded), new Set(), loaded)
    extract(loaded)
    for (const [index, step] of edits.entries()) {
      const modified = new Set<string>()
      const removed = new Set<string>()
      for (const [path, code] of step.writes) {
        write(path, code)
        ;(code === null ? removed : modified).add(join(root, path))
      }
      const before = loaded
      loaded = reached()
      // New modules build too
      for (const path of loaded) if (!before.includes(path)) modified.add(path)
      const build = await live.run(modified, removed, loaded)
      moved += build.filter((path) => !modified.has(path)).length
      extract(build)
      const state = snapshot()
      // A fresh watch restores what the loaders persisted of the engine
      write('df/sheet.json', wasm.exportSheet())
      write('df/classMap.json', wasm.exportClassMap())
      write('df/fileMap.json', wasm.exportFileMap())
      const session = wasm.createSession()
      wasm.selectSession(session)
      try {
        const fresh = start(root)
        await fresh.run(new Set(loaded), new Set(), loaded)
        extract(loaded)
        expect({ seed, step: index, kind: step.kind, state }).toEqual({
          seed,
          step: index,
          kind: step.kind,
          state: snapshot(),
        })
        await fresh.end()
      } finally {
        wasm.selectSession(liveSession)
        wasm.dropSession(session)
      }
    }
    await live.end()
  } finally {
    wasm.selectSession(0)
    rmSync(root, { recursive: true, force: true })
    wasm.resetStateForTesting()
  }
  return { moved }
}

describe('watch after structural changes', () => {
  for (const options of [
    { singleCss: false, debug: false },
    { singleCss: false, debug: true },
    { singleCss: true, debug: false },
  ])
    it(`holds what a fresh start of the same sources and state holds (${JSON.stringify(options)})`, async () => {
      let moved = 0
      for (let seed = 1; seed <= 8; seed++)
        moved += (await replay(seed, 14, options)).moved
      // The plan moved modules into other stylesheets, which built again
      if (!options.singleCss) expect(moved).toBeGreaterThan(5)
    }, 60_000)
})
