import * as fs from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it, spyOn } from 'bun:test'

import { createKeptSources } from '../kept-sources'
import {
  collectReservationInputs,
  type ReservationDiscoveryOptions,
} from '../reservation-discovery'
import { withSourceCache } from '../source-cache'
import { fixture } from './reservation-fixture'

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

const COLORS = ['red', 'blue', 'teal', 'gold']

/** A component importing some of `names`, styled with `color` */
function component(
  name: string,
  rand: ReturnType<typeof random>,
  names: readonly string[],
) {
  const imports = names
    .filter((other) => other !== name && rand.int(3) === 0)
    .map((other) => `import { ${other} } from './${other}'`)
  if (rand.int(2)) imports.push("import { tone } from '@/tokens'")
  return `import { Box } from '@devup-ui/react'\n${imports.join('\n')}\nexport const ${name} = () => <Box color="${rand.pick(COLORS)}" />\n`
}

/**
 * Replay random edits on a project and, after each, discover it twice: from
 * disk and through kept sources, as the dev server's reservations do. The
 * watcher reports each write or misses it at random.
 */
function replay(seed: number, settled: boolean) {
  const rand = random(seed)
  using project = fixture()
  project.write(
    'tsconfig.json',
    JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
  )
  let time = 0
  const write = (path: string, code: string) => {
    project.write(path, code)
    // A file system whose every write moves the stamp, long before the read
    if (settled) {
      const at = new Date(Date.UTC(2001, 0, 1) + ++time * 1000)
      fs.utimesSync(join(project.root, path), at, at)
    }
  }
  const names = ['A', 'B', 'C', 'D', 'E']
  const files = new Map<string, string>()
  const set = (path: string, code: string) => {
    files.set(path, code)
    write(path, code)
  }
  set('src/tokens.ts', "export const tone = 'red'\n")
  for (const name of names) set(`src/${name}.tsx`, component(name, rand, names))
  const kept = createKeptSources(
    settled ? () => Date.now() + 3_600_000 : Date.now,
  )
  const options: ReservationDiscoveryOptions = {
    roots: [join(project.root, 'src')],
    cwd: project.root,
    package: '@devup-ui/react',
    importAliases: {},
  }
  let reads = 0
  let total = 0
  for (let step = 0; step < 30; step++) {
    const present = [...files.keys()].filter((path) => path !== 'src/tokens.ts')
    const target = rand.pick(present)
    const name = target.slice(4, -4)
    const changed: string[] = []
    switch (rand.pick(['color', 'color', 'imports', 'tone', 'add', 'remove'])) {
      case 'color': {
        // Often the same size: only the stamp tells the change
        const code = files
          .get(target)!
          .replace(/color="\w+"/, `color="${rand.pick(COLORS)}"`)
        set(target, code)
        changed.push(target)
        break
      }
      case 'imports':
        set(target, component(name, rand, names))
        changed.push(target)
        break
      case 'tone':
        set('src/tokens.ts', `export const tone = '${rand.pick(COLORS)}'\n`)
        changed.push('src/tokens.ts')
        break
      case 'add': {
        const added = `src/N${step}.tsx`
        set(added, component(`N${step}`, rand, names))
        changed.push(added)
        break
      }
      default:
        if (present.length > 2) {
          fs.rmSync(join(project.root, target))
          files.delete(target)
          changed.push(target)
        }
    }
    // The watcher reports a write or misses it
    for (const path of changed)
      if (rand.int(2)) kept.forget(join(project.root, path))
    const disk = withSourceCache(
      () => collectReservationInputs(options),
      new Map(),
    )
    using read = spyOn(fs, 'readFileSync')
    const through = withSourceCache(
      () =>
        collectReservationInputs({
          ...options,
          readSource: kept.read,
          importedSpecifiers: kept.importedSpecifiers,
        }),
      new Map(),
    )
    kept.sweep()
    const sources = new Set(through.dependencies)
    reads += read.mock.calls.filter(([path]) =>
      sources.has(resolve(String(path)).replaceAll('\\', '/')),
    ).length
    total += sources.size
    expect({ seed, step, inventory: through }).toEqual({
      seed,
      step,
      inventory: disk,
    })
  }
  return { reads, total }
}

describe('kept sources', () => {
  it('discover exactly what a discovery from disk finds over random edits', () => {
    let reads = 0
    let total = 0
    for (let seed = 1; seed <= 12; seed++) {
      const settled = replay(seed, true)
      reads += settled.reads
      total += settled.total
      // Files written moments ago are read every time
      const fresh = replay(seed, false)
      expect(fresh.reads).toBeGreaterThanOrEqual(fresh.total)
    }
    // Settled files are mostly served without a read
    expect(reads).toBeLessThan(total / 3)
  }, 60_000)
})
