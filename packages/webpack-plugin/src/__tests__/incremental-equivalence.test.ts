import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import * as utils from '@devup-ui/plugin-utils'
import { describe, expect, it } from 'bun:test'

import { DevupUIWebpackPlugin } from '../plugin'
import { createWebpackReservation } from '../reservation'
import { createWatchedSources } from '../watched-sources'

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
 * Replay `steps` with every reservation incremental or full, returning the
 * engine's numbering after each step and how many rows each reservation
 * extracted
 */
function replay(
  seed: number,
  steps: number,
  incremental: boolean,
  singleCss: boolean,
  /** Read the sources as watch mode does, through what webpack's watcher reports */
  watched = false,
) {
  const watcher = random(seed * 7 + 3)
  let reads = 0
  let diskReads = 0
  const sources = createWatchedSources((path) => {
    diskReads++
    return readSource(path)
  })
  /** The files the last compilation depends on, which the watcher watches */
  let dependencies: string[] = []
  const watchedRead = (path: string) => {
    reads++
    return sources.read(path)
  }
  const { files, steps: edits } = plan(seed, steps)
  const present = new Set(files.keys())
  const root = mkdtempSync(join(tmpdir(), 'devup-incremental-'))
  const write = (path: string, code: string | null) => {
    const file = join(root, path)
    if (code === null) return rmSync(file)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, code)
  }
  wasm.resetStateForTesting()
  wasm.registerTheme(themeOf(0))
  let epoch = 0
  const extracted: number[] = []
  const reserve = createWebpackReservation(
    {
      ...new DevupUIWebpackPlugin({ engine: 'wasm' }).options,
      package: PKG,
      cssDir: join(root, 'df', 'devup-ui'),
      singleCss,
      include: [],
    },
    {},
    {
      reserveClassSlots: (rows, ...rest) => {
        extracted.push(rows.length)
        return wasm.reserveClassSlots(rows, ...rest)
      },
      setModuleResolver: (resolver) => wasm.setModuleResolver(resolver),
    },
    () => epoch,
  )
  const options = { context: root, entry: {} }
  const snapshots: string[] = []
  const counts: number[][] = []
  try {
    for (const [path, code] of files) write(path, code)
    for (const step of [undefined, ...edits]) {
      for (const [path, code] of step?.writes ?? []) {
        write(path, code)
        if (code === null) present.delete(path)
        else present.add(path)
        if (code === null) {
          // What the plugin does with webpack's removed files
          epoch++
          wasm.removeFile(path)
        }
      }
      if (step?.theme !== undefined) {
        epoch++
        wasm.registerTheme(themeOf(step.theme))
      }
      if (watched) {
        if (step === undefined || watcher.int(6) === 0)
          sources.changed(undefined, undefined)
        else {
          const modified = new Set<string>()
          const removed = new Set<string>()
          // The watcher reports every write to a file the last compilation
          // depends on, and may report others
          for (const [path, code] of step.writes) {
            const file = join(root, path)
            if (dependencies.includes(file) || watcher.int(2))
              (code === null ? removed : modified).add(file)
          }
          sources.changed(modified, removed)
        }
        // What the plugin does once the theme changes
        if (step?.theme !== undefined) sources.forget()
      }
      extracted.length = 0
      if (incremental)
        reserve.changed(options, watched ? watchedRead : undefined)
      else reserve(options)
      counts.push([...extracted])
      if (watched) {
        // The compilation depends on some of the files, as webpack's graph
        dependencies = [...present]
          .filter(() => watcher.int(4) > 0)
          .map((path) => join(root, path))
        sources.watched(dependencies, watcher.int(8) ? {} : undefined)
      }
      // The loaders extract what webpack requests, in request order
      wasm.setModuleResolver(
        utils.createModuleResolver({
          cwd: root,
          toId: (path) => path.slice(root.length + 1).replaceAll('\\', '/'),
        }),
      )
      for (const path of step?.live ?? []) {
        try {
          wasm.codeExtract(
            path,
            readSource(join(root, path)),
            PKG,
            './df/devup-ui',
            singleCss,
            false,
            true,
            {},
          )
        } catch {
          // A source the loader cannot extract reports its error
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
  return {
    snapshots,
    counts,
    kinds: edits.map(({ kind }) => kind),
    reads,
    diskReads,
  }
}

function readSource(path: string): string {
  return utils.readSource(path)
}

/**
 * Each test replays 12 seeds of 24 steps twice through the engine: about 4 s
 * on a CI runner, too close to bun's 5 s default to pass on a slow one
 */
const REPLAY_TIMEOUT = 60_000

describe('incremental reservation', () => {
  for (const singleCss of [true, false])
    it(
      `numbers exactly as a full reservation over random edit sequences (singleCss=${singleCss})`,
      () => {
        let partial = 0
        let skipped = 0
        for (let seed = 1; seed <= 12; seed++) {
          const full = replay(seed, 24, false, singleCss)
          const changed = replay(seed, 24, true, singleCss)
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
        expect(partial).toBeGreaterThan(20)
        expect(skipped).toBeGreaterThan(5)
      },
      REPLAY_TIMEOUT,
    )

  for (const singleCss of [true, false])
    it(
      `numbers exactly as a full reservation reading the sources webpack's watcher reports changed (singleCss=${singleCss})`,
      () => {
        let reads = 0
        let diskReads = 0
        for (let seed = 1; seed <= 12; seed++) {
          const full = replay(seed, 24, false, singleCss)
          const watched = replay(seed, 24, true, singleCss, true)
          for (const [index, snapshot] of full.snapshots.entries())
            expect({
              seed,
              step: index,
              kind: watched.kinds[index - 1],
              snapshot: watched.snapshots[index],
            }).toEqual({
              seed,
              step: index,
              kind: watched.kinds[index - 1],
              snapshot,
            })
          reads += watched.reads
          diskReads += watched.diskReads
        }
        // Many reads take what was read before
        expect(diskReads).toBeLessThan(reads * 0.75)
      },
      REPLAY_TIMEOUT,
    )
})
