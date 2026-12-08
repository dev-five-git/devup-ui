import * as fs from 'node:fs'
import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it, spyOn } from 'bun:test'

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

function component(name: string, rand: ReturnType<typeof random>): string {
  const imports = [`import { Box, Text, css } from '${PKG}'`]
  const props = [
    `bg="${rand.pick(COLORS)}"`,
    `p={${JSON.stringify(rand.pick(SIZES))}}`,
    // Expands to a class per breakpoint the theme gives the token
    ...(rand.int(2) ? ['w="$gapX"'] : []),
  ]
  let extra = ''
  switch (rand.int(5)) {
    case 0:
      imports.push("import { tone, gap } from './tokens'")
      props.push('color={tone}', 'm={gap}')
      break
    case 1:
      imports.push("import { card } from './card.css'")
      extra = ' className={card}'
      break
    case 2:
      imports.push("import { Btn } from './Btn'")
      break
    case 3:
      props.push(`_hover={{ color: "${rand.pick(COLORS)}" }}`)
      break
    default:
      props.push(`className={css({ w: ${JSON.stringify(rand.pick(SIZES))} })}`)
  }
  const inner = imports.some((line) => line.includes('Btn'))
    ? `<Btn>${name}</Btn>`
    : `<Text typography="body">${name}</Text>`
  return `${imports.join('\n')}\nexport function ${name}() {\n  return <Box ${props.join(' ')}${extra}>${inner}</Box>\n}\n`
}

function initialFiles(rand: ReturnType<typeof random>): Files {
  const files: Files = new Map([
    ['src/tokens.ts', `export const tone = 'red'\nexport const gap = 2\n`],
    [
      'src/card.css.ts',
      `import { style } from '${PKG}'\nimport { tone } from './tokens'\nexport const card = style({ color: tone, padding: 3 })\n`,
    ],
    [
      'src/Btn.tsx',
      `import { styled } from '${PKG}'\nexport const Btn = styled('button')({ bg: 'blue', px: 4 })\n`,
    ],
  ])
  for (const name of ['A', 'B', 'C', 'D', 'E', 'F'])
    files.set(`src/${name}.tsx`, component(name, rand))
  files.set(
    'src/index.ts',
    ['A', 'B', 'C'].map((name) => `export * from './${name}'`).join('\n'),
  )
  return files
}

type Step = {
  readonly kind: string
  /** Files to write, or `null` to delete */
  readonly writes: ReadonlyMap<string, string | null>
  readonly theme?: number
  /** The files the loaders extract after the reservation, in order */
  readonly live: readonly string[]
}

const THEMES = [0, 1, 2]

/** The edits a developer makes, one per step */
function plan(seed: number, steps: number): { files: Files; steps: Step[] } {
  const rand = random(seed)
  const files = initialFiles(rand)
  const initial = new Map(files)
  const list: Step[] = []
  let added = 0
  for (let index = 0; index < steps; index++) {
    const components = [...files.keys()].filter((path) =>
      /src\/(?!Btn)[A-Z]\w*\.tsx$/.test(path),
    )
    const writes = new Map<string, string | null>()
    let theme: number | undefined
    const kind = rand.pick([
      'style',
      'style',
      'style',
      'style',
      'tokens',
      'card',
      'btn',
      'imports',
      'add',
      'remove',
      'rename',
      'theme',
      'same',
      'undo',
    ] as const)
    const target = rand.pick(components)
    switch (kind) {
      case 'style':
        writes.set(
          target,
          files
            .get(target)!
            .replace(/bg="[^"]*"/, `bg="${rand.pick(COLORS)}"`)
            .replace(/p=\{[^}]*\}/, `p={${JSON.stringify(rand.pick(SIZES))}}`),
        )
        break
      case 'tokens':
        writes.set(
          'src/tokens.ts',
          `export const tone = '${rand.pick(COLORS)}'\nexport const gap = ${rand.pick([1, 2, 5, 9])}\n`,
        )
        break
      case 'card':
        writes.set(
          'src/card.css.ts',
          files
            .get('src/card.css.ts')!
            .replace(/padding: \d+/, `padding: ${rand.int(9)}`),
        )
        break
      case 'btn':
        writes.set(
          'src/Btn.tsx',
          files.get('src/Btn.tsx')!.replace(/px: \d+/, `px: ${rand.int(9)}`),
        )
        break
      case 'imports':
        writes.set(target, component(target.slice(4, -4), rand))
        break
      case 'add':
        writes.set(`src/N${added++}.tsx`, component(`N${added}`, rand))
        break
      case 'remove':
        if (components.length > 2) writes.set(target, null)
        break
      case 'rename':
        writes.set(target, null)
        writes.set(
          `src/R${added++}.tsx`,
          files.get(target)!.replace(/function \w+/, `function R${added}`),
        )
        break
      case 'theme':
        theme = rand.pick(THEMES)
        break
      case 'same':
        writes.set(target, files.get(target)!)
        break
      case 'undo':
        for (const [path, code] of initial)
          if (files.get(path) !== code && files.has(path))
            writes.set(path, code)
        break
    }
    for (const [path, code] of writes)
      if (code === null) files.delete(path)
      else files.set(path, code)
    const present = [...files.keys()]
    const live = Array.from({ length: rand.int(4) }, () => rand.pick(present))
    list.push({ kind, writes, theme, live: [...new Set(live)] })
  }
  return { files: initial, steps: list }
}

/** A theme whose tokens span `variant` more breakpoints */
function themeOf(variant: number) {
  const breakpoints = <T>(value: T) =>
    Array.from({ length: variant + 1 }, (_, index) =>
      index === 0 || index === variant ? value : null,
    )
  return {
    colors: { default: { primary: ['red', 'navy', 'orange'][variant] } },
    length: { default: { gapX: breakpoints(`${variant + 1}px`) } },
    typography: {
      body: breakpoints({
        fontFamily: 'serif',
        fontSize: `${14 + variant}px`,
        lineHeight: 1.2,
      }),
    },
  }
}

/**
 * Replay `steps` on the dev server's reservation, telling it each changed
 * file as the watcher does or, as before, invalidating every slot on every
 * step. Returns the engine's numbering after each step, how many rows each
 * reservation extracted and how many sources the reservations read from disk.
 * With `settled`, every write moves the file's stamp and lies long before the
 * reservation reads it, so the reservation serves the files it read before.
 */
async function replay(
  seed: number,
  steps: number,
  incremental: boolean,
  singleCss: boolean,
  settled = false,
) {
  const { files, steps: edits } = plan(seed, steps)
  // Ids are absolute: both replays of a sequence use the same directory
  const root = join(tmpdir(), `devup-vite-incremental-${process.pid}`)
  rmSync(root, { recursive: true, force: true })
  const cssDir = join(root, 'df', 'devup-ui')
  const id = (path: string) => join(root, path).replaceAll('\\', '/')
  const write = (path: string, code: string | null) => {
    const file = join(root, path)
    if (code === null) return rmSync(file)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, code)
    if (!settled) return
    const at = new Date(Date.UTC(2001, 0, 1) + ++written * 1000)
    utimesSync(file, at, at)
  }
  let written = 0
  const start = Date.now()
  using _clock = settled
    ? spyOn(Date, 'now').mockImplementation(() => start + 3_600_000)
    : undefined
  wasm.resetStateForTesting()
  wasm.registerTheme(themeOf(0))
  const extracted: number[] = []
  const reserveClassSlots = wasm.reserveClassSlots.bind(wasm)
  using _ = spyOn(wasm, 'reserveClassSlots').mockImplementation(
    (rows, ...rest) => {
      extracted.push(rows.length)
      return reserveClassSlots(rows, ...rest)
    },
  )
  const reservation = createViteReservation(wasm, {
    package: PKG,
    include: [],
    importAliases: {},
    singleCss,
    cssDir,
    distDir: join(root, 'df'),
  })
  const snapshots: string[] = []
  const counts: number[][] = []
  let reads = 0
  try {
    for (const [path, code] of files) write(path, code)
    reservation.configure({ root, command: 'serve' })
    for (const step of [undefined, ...edits]) {
      for (const [path, code] of step?.writes ?? []) {
        write(path, code)
        // What `watchChange` does with the file Vite reports
        if (incremental) reservation.invalidate(id(path))
        if (code === null) {
          utils.touchEngine(wasm)
          wasm.removeFile(id(path))
        }
      }
      if (step?.theme !== undefined) {
        utils.touchEngine(wasm)
        wasm.registerTheme(themeOf(step.theme))
        // Only the engine's epoch tells the incremental reservation the
        // theme changed: the plugin invalidates every slot besides
        if (incremental) reservation.invalidate(id('src/tokens.ts'))
      }
      if (!incremental) reservation.invalidate()
      extracted.length = 0
      using read = spyOn(fs, 'readFileSync')
      await reservation.reserve()
      reads += read.mock.calls.filter(([path]) =>
        /[\\/]src[\\/].*\.tsx?$/.test(String(path)),
      ).length
      read.mockRestore()
      counts.push([...extracted])
      // The transforms extract what Vite requests, in request order, through
      // the module resolver the reservation left in the engine
      for (const path of step?.live ?? []) {
        const file = id(path)
        const directory = relative(dirname(file), cssDir).replaceAll('\\', '/')
        try {
          wasm.codeExtract(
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
      snapshots.push(
        [wasm.exportClassMap(), wasm.exportFileMap(), wasm.exportSheet()].join(
          '\n',
        ),
      )
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
    wasm.resetStateForTesting()
  }
  return { snapshots, counts, reads, kinds: edits.map(({ kind }) => kind) }
}

describe('incremental dev reservation', () => {
  for (const singleCss of [true, false])
    it(`numbers exactly as a full reservation over random edit sequences (singleCss=${singleCss})`, async () => {
      let partial = 0
      let skipped = 0
      for (let seed = 1; seed <= 12; seed++) {
        const full = await replay(seed, 24, false, singleCss)
        const changed = await replay(seed, 24, true, singleCss)
        for (const [index, snapshot] of full.snapshots.entries())
          expect({
            seed,
            step: index,
            kind: changed.kinds[index - 1],
            snapshot: changed.snapshots[index],
          }).toEqual({
            seed,
            step: index,
            kind: changed.kinds[index - 1],
            snapshot,
          })
        const rows = full.counts.map((count) => count[0]!)
        for (const [index, count] of changed.counts.entries()) {
          if (count.length === 0) skipped++
          else if (count[0]! < rows[index]!) partial++
        }
      }
      // The sequences reserve only some rows, and nothing, often enough
      expect(partial).toBeGreaterThan(100)
      expect(skipped).toBeGreaterThan(10)
    }, 60_000)

  for (const singleCss of [true, false])
    it(`numbers exactly as a full reservation while serving settled sources it read before (singleCss=${singleCss})`, async () => {
      let fullReads = 0
      let keptReads = 0
      for (let seed = 1; seed <= 12; seed++) {
        const full = await replay(seed, 24, false, singleCss, true)
        const kept = await replay(seed, 24, true, singleCss, true)
        for (const [index, snapshot] of full.snapshots.entries())
          expect({
            seed,
            step: index,
            snapshot: kept.snapshots[index],
          }).toEqual({ seed, step: index, snapshot })
        fullReads += full.reads
        keptReads += kept.reads
      }
      // A full reservation forgets what it read; the edits read only the
      // files they changed
      expect(keptReads).toBeLessThan(fullReads / 3)
    }, 60_000)
})
