import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it, spyOn } from 'bun:test'

import { DevupUI } from '../plugin'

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
      'imports',
      'imports',
      'add',
      'orphan',
      'remove',
      'rename',
      'entry',
    ] as const)
    const target = rand.pick(present)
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
        writes.set(
          `src/${target}.tsx`,
          component(
            target,
            present.filter((other) => other !== target),
            rand,
          ),
        )
        break
      case 'add': {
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

type Setup = Parameters<ReturnType<typeof DevupUI>['setup']>[0]
type Tap = (...args: unknown[]) => unknown
type Transform = (context: object) => Promise<unknown>

/** An Rsbuild dev server of the plugin, its one environment's compiler */
async function devServer(root: string, singleCss: boolean) {
  const transforms: { css: boolean; handler: Transform }[] = []
  const configs: ((config: object, utils: object) => void)[] = []
  const ends: (() => void)[] = []
  await DevupUI({ engine: 'wasm', singleCss }).setup({
    context: { rootPath: root, action: 'dev' },
    onCloseBuild: (end: () => void) => ends.push(end),
    modifyRspackConfig: (fn: (typeof configs)[number]) => configs.push(fn),
    onBeforeBuild() {},
    modifyRsbuildConfig() {},
    transform: ({ test }: { test: unknown }, handler: Transform) =>
      transforms.push({ css: typeof test === 'string', handler }),
  } as unknown as Setup)
  const taps = new Map<string, Tap[]>()
  const compiler = {
    options: { entry: { index: './src/main.tsx' }, context: root },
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
    modifiedFiles: undefined as Set<string> | undefined,
    removedFiles: undefined as Set<string> | undefined,
  }
  const config: { plugins?: { apply(compiler: object): void }[] } = {}
  const environment = { name: 'web', entry: compiler.options.entry }
  configs[1]!(config, { environment })
  for (const plugin of config.plugins ?? []) plugin.apply(compiler)
  const source = transforms.find(({ css }) => !css)!.handler
  /** The code each module was last built with */
  const built = new Map<string, string>()
  const call = (name: string, ...args: unknown[]) => {
    for (const fn of taps.get(name) ?? []) fn(...args)
  }
  const hook = { tap() {} }
  return {
    /** A watch run: the modules it builds of `loaded` */
    async run(modified: Set<string>, removed: Set<string>, loaded: string[]) {
      compiler.modifiedFiles = modified
      compiler.removedFiles = removed
      // The dev server's build alone
      using _ = spyOn(utils, 'getBuildOwnership').mockReturnValue({
        running: 1,
        generation: 0,
      })
      call('watchRun')
      call('thisCompilation', {
        hooks: {
          finishModules: hook,
          processAssets: hook,
          needAdditionalPass: hook,
        },
        errors: [],
      })
      const build = loaded.filter((path) => compiler.modifiedFiles?.has(path))
      for (const path of build.sort())
        try {
          const output = (await source({
            code: utils.readSource(path),
            resourcePath: path,
            environment,
            addDependency() {},
            addMissingDependency() {},
          })) as { code: string }
          built.set(path, output.code)
        } catch {
          // The transform reports the error of a file it cannot extract
          built.delete(path)
        }
      // The compilation depends on the modules it holds and the stylesheets
      // they import
      const fileDependencies = new Set(loaded)
      for (const path of loaded)
        for (const [, request] of (built.get(path) ?? '').matchAll(
          /import\s*["']([^"']+\.css)["']/g,
        ))
          fileDependencies.add(join(dirname(path), request!))
      call('done', {
        compilation: { fileDependencies },
        hasErrors: () => false,
      })
      return build
    },
    end: () => {
      call('watchClose')
      for (const end of ends) end()
    },
  }
}

/** The stylesheets in `df/` of `root`, by name */
function stylesheets(root: string) {
  const directory = join(root, 'df', 'devup-ui')
  return Object.fromEntries(
    readdirSync(directory)
      .sort()
      .map((name) => [name, readFileSync(join(directory, name), 'utf-8')]),
  )
}

/**
 * Replay the steps on a dev server, then, after every step that started
 * its engine again, start a fresh dev server over the same sources and
 * build every module the entry reaches: both must hold the same state.
 */
async function replay(seed: number, steps: number, singleCss: boolean) {
  const { files, steps: edits } = plan(seed, steps)
  const root = mkdtempSync(join(tmpdir(), 'devup-rsbuild-structure-'))
  const write = (path: string, code: string | null) => {
    const file = join(root, path)
    if (code === null) return rmSync(file)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, code)
  }
  const reached = () =>
    utils.computeReachableFiles({
      srcDir: join(root, 'src'),
      entries: [join(root, 'src/main.tsx')],
    })
  const snapshot = () =>
    [
      wasm.exportClassMap(),
      wasm.exportFileMap(),
      wasm.exportSheet(),
      wasm.exportCanonicalMap(),
    ].join('\n')
  wasm.resetStateForTesting()
  const liveSession = wasm.createSession()
  wasm.selectSession(liveSession)
  const compared: string[] = []
  using resets = spyOn(wasm, 'resetBuildState')
  // No compilation is started by a file event here
  using _ = spyOn(utils, 'watchSourceFiles').mockReturnValue(() => {})
  try {
    for (const [path, code] of files) write(path, code)
    write('devup.json', '{"theme":{"colors":{"default":{"primary":"red"}}}}')
    const live = await devServer(root, singleCss)
    let loaded = reached()
    await live.run(new Set(loaded), new Set(), loaded)
    for (const [index, step] of edits.entries()) {
      const modified = new Set<string>()
      const removed = new Set<string>()
      for (const [path, code] of step.writes) {
        write(path, code)
        ;(code === null ? removed : modified).add(join(root, path))
      }
      const previous = loaded
      loaded = reached()
      for (const path of loaded)
        if (!previous.includes(path)) modified.add(path)
      const before = resets.mock.calls.length
      const built = await live.run(modified, removed, loaded)
      if (resets.mock.calls.length === before) continue
      // Started again: every module the entry reaches built again
      expect(built).toEqual([...loaded].sort())
      const state = snapshot()
      // What the session left in df/; a fresh start writes into an empty one
      const sheets = stylesheets(root)
      rmSync(join(root, 'df', 'devup-ui'), { recursive: true })
      const session = wasm.createSession()
      wasm.selectSession(session)
      try {
        const fresh = await devServer(root, singleCss)
        await fresh.run(new Set(loaded), new Set(), loaded)
        expect({ seed, step: index, kind: step.kind, state, sheets }).toEqual({
          seed,
          step: index,
          kind: step.kind,
          state: snapshot(),
          sheets: stylesheets(root),
        })
        fresh.end()
      } finally {
        wasm.selectSession(liveSession)
        wasm.dropSession(session)
      }
      compared.push(step.kind)
    }
    live.end()
  } finally {
    wasm.selectSession(0)
    rmSync(root, { recursive: true, force: true })
    wasm.resetStateForTesting()
  }
  return compared
}

describe('dev server after structural changes', () => {
  for (const singleCss of [false, true])
    it(`holds what a fresh start of the same sources holds (singleCss=${singleCss})`, async () => {
      const kinds = new Map<string, number>()
      for (let seed = 1; seed <= 8; seed++)
        for (const kind of await replay(seed, 14, singleCss))
          kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
      for (const kind of ['add', 'orphan', 'remove', 'rename', 'entry'])
        expect({ kind, compared: (kinds.get(kind) ?? 0) > 1 }).toEqual({
          kind,
          compared: true,
        })
    }, 60_000)
})
