import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it } from 'bun:test'

import { createViteReservation } from '../reservation'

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
  if (rand.int(3) === 0) imports.push("import { tone } from './tokens'")
  const props = [
    `bg="${rand.pick(COLORS)}"`,
    `p={${JSON.stringify(rand.pick(SIZES))}}`,
    ...(rand.int(2) ? ['w="$gapX"'] : []),
    ...(imports.some((line) => line.includes('tokens'))
      ? ['color={tone}']
      : []),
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
  const files: Files = new Map([
    ['src/tokens.ts', `export const tone = 'red'\n`],
  ])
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
    `import { A } from './A'\nimport { B } from './B'\nexport const App = [A, B]\n`,
  )
  return files
}

type Step = {
  readonly kind: string
  /** Files to write, or `null` to delete */
  readonly writes: ReadonlyMap<string, string | null>
  readonly theme?: number
  /** The files the page loads after the step, besides the ones it loaded */
  readonly load: readonly string[]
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
    let theme: number | undefined
    const kind = rand.pick([
      'style',
      'style',
      'style',
      'tokens',
      'imports',
      'imports',
      'add',
      'orphan',
      'remove',
      'rename',
      'mention',
      'theme',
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
      case 'tokens':
        writes.set(
          'src/tokens.ts',
          `export const tone = '${rand.pick(COLORS)}'\n`,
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
      case 'mention':
        // The file names the package, or no longer does
        writes.set(
          'src/tokens.ts',
          files.get('src/tokens.ts')!.includes(PKG)
            ? `export const tone = 'red'\n`
            : `export const tone = 'red'\nexport const from = '${PKG}'\n`,
        )
        break
      case 'theme':
        theme = rand.int(3)
        break
    }
    for (const [path, code] of writes)
      if (code === null) files.delete(path)
      else files.set(path, code)
    const load = Array.from(
      { length: rand.int(3) },
      () => `src/${rand.pick(names(files))}.tsx`,
    )
    list.push({ kind, writes, theme, load })
  }
  return { files: initial, steps: list }
}

/** A theme whose tokens span `variant` more breakpoints */
function themeOf(variant: number) {
  return {
    colors: { default: { primary: ['red', 'navy', 'orange'][variant] } },
    length: {
      default: {
        gapX: Array.from({ length: variant + 1 }, (_, index) =>
          index === 0 || index === variant ? `${variant + 1}px` : null,
        ),
      },
    },
  }
}

/**
 * The dev server's engine session: set up as the plugin's start sets it up
 * (theme, file numbers in path order), then its reservation, which plans and
 * reserves before any module extracts. Running the reservation's
 * `restructure` resets it and sets it up again in the same order.
 */
function devSession(root: string, singleCss: boolean, theme: () => number) {
  const session = utils.openCompilerSession(wasm)
  const { compiler } = session
  const cssDir = join(root, 'df', 'devup-ui')
  const setUp = () => {
    utils.touchEngine(compiler)
    compiler.registerTheme(themeOf(theme()))
    utils.seedFileNumbers(
      compiler,
      utils.collectNumberedFiles({
        roots: [join(root, 'src')],
        cwd: root,
        needles: utils.extractedNeedles(PKG, {}),
        importAliases: {},
      }),
    )
  }
  setUp()
  let restructures = 0
  const reservation = createViteReservation(compiler, {
    package: PKG,
    include: [],
    importAliases: {},
    singleCss,
    cssDir,
    distDir: join(root, 'df'),
    restructure() {
      compiler.resetBuildState()
      setUp()
      restructures++
      return async () => {}
    },
  })
  reservation.configure({ root, command: 'serve' })
  /** Extract `paths` as the transforms do, in path order */
  const extract = (paths: Iterable<string>) => {
    for (const path of [...paths].sort()) {
      const file = join(root, path).replaceAll('\\', '/')
      const directory = relative(dirname(file), cssDir).replaceAll('\\', '/')
      try {
        compiler.codeExtract(
          file,
          utils.readSource(join(root, path)),
          PKG,
          directory.startsWith('./') ? directory : `./${directory}`,
          singleCss,
          true,
          false,
          {},
        )
      } catch {
        // A source the transform cannot extract reports its error
      }
    }
  }
  const snapshot = () =>
    [
      compiler.exportClassMap(),
      compiler.exportFileMap(),
      compiler.exportSheet(),
      singleCss ? '' : compiler.getCss(null, false),
    ].join('\n')
  return {
    compiler,
    reservation,
    extract,
    snapshot,
    get restructures() {
      return restructures
    },
    close: () => session.close(),
  }
}

/**
 * Replay the steps on a dev session, then, after every step that changed
 * what it plans from, start a fresh session over the same sources and load
 * the same modules: both must hold the same state.
 */
async function replay(seed: number, steps: number, singleCss: boolean) {
  const { files, steps: edits } = plan(seed, steps)
  const root = join(tmpdir(), `devup-vite-structure-${process.pid}`)
  rmSync(root, { recursive: true, force: true })
  const id = (path: string) => join(root, path).replaceAll('\\', '/')
  const write = (path: string, code: string | null) => {
    const file = join(root, path)
    if (code === null) return rmSync(file)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, code)
  }
  wasm.resetStateForTesting()
  let theme = 0
  const compared: string[] = []
  const missed: string[] = []
  try {
    for (const [path, code] of files) write(path, code)
    const live = devSession(root, singleCss, () => theme)
    /** The modules the page loaded, which a full reload loads again */
    const loaded = new Set(['src/main.tsx', 'src/A.tsx', 'src/B.tsx'])
    await live.reservation.reserve()
    live.extract(loaded)
    for (const [index, step] of edits.entries()) {
      for (const [path, code] of step.writes) {
        write(path, code)
        // What the watcher and the hooks do with the file Vite reports
        live.reservation.invalidate(
          id(path),
          undefined,
          code === null ? 'delete' : files.has(path) ? 'update' : 'create',
        )
        if (code === null) {
          utils.touchEngine(live.compiler)
          live.compiler.removeFile(id(path))
          loaded.delete(path)
          files.delete(path)
        } else files.set(path, code)
      }
      if (step.theme !== undefined) {
        theme = step.theme
        utils.touchEngine(live.compiler)
        live.compiler.registerTheme(themeOf(theme))
        live.reservation.invalidate()
      }
      const before = live.restructures
      await live.reservation.reserve()
      const again = live.restructures !== before
      for (const path of step.load) loaded.add(path)
      // After a reset, the full reload extracts every module again; an edit
      // extracts the modules it changed and the ones the page loads now
      live.extract(
        again
          ? loaded
          : [...step.writes.keys(), ...step.load].filter(
              (path) => loaded.has(path) && files.has(path),
            ),
      )
      const changedFiles = [...step.writes.keys()].some(
        (path) => step.writes.get(path) === null || !files.has(path),
      )
      if (['add', 'orphan', 'rename'].includes(step.kind) && !again)
        missed.push(`${step.kind} at ${index}`)
      if (changedFiles && !again) missed.push(`${step.kind} at ${index}`)
      if (!again) continue
      const state = live.snapshot()
      const fresh = devSession(root, singleCss, () => theme)
      try {
        await fresh.reservation.reserve()
        fresh.extract(loaded)
        expect({ seed, step: index, kind: step.kind, state }).toEqual({
          seed,
          step: index,
          kind: step.kind,
          state: fresh.snapshot(),
        })
      } finally {
        fresh.close()
      }
      compared.push(step.kind)
      // The live session's resolver again
      live.reservation.invalidate()
      await live.reservation.reserve()
    }
    live.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
    wasm.resetStateForTesting()
  }
  return { compared, missed }
}

describe('dev reservation after structural changes', () => {
  for (const singleCss of [false, true])
    it(`holds what a fresh start of the same sources holds (singleCss=${singleCss})`, async () => {
      const kinds = new Map<string, number>()
      for (let seed = 1; seed <= 10; seed++) {
        const { compared, missed } = await replay(seed, 16, singleCss)
        expect({ seed, missed }).toEqual({ seed, missed: [] })
        for (const kind of compared) kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
      }
      // Every kind of structural change was compared, often
      for (const kind of [
        'imports',
        'add',
        'orphan',
        'remove',
        'rename',
        'mention',
      ])
        expect({ kind, compared: (kinds.get(kind) ?? 0) > 2 }).toEqual({
          kind,
          compared: true,
        })
    }, 60_000)
})
