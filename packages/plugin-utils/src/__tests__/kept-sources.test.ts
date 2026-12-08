import * as fs from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it, spyOn } from 'bun:test'

import { importedSpecifiers } from '../import-graph'
import { createKeptSources, SETTLED_MS } from '../kept-sources'
import { type SourceCache, withSourceCache } from '../source-cache'
import { fixture } from './reservation-fixture'

/** Give `path` a modification time `seconds` after 2001, far in the past */
function age(path: string, seconds: number) {
  const time = new Date(Date.UTC(2001, 0, 1) + seconds * 1000)
  fs.utimesSync(path, time, time)
}

/** A clock long past every write the tests make */
const later = () => Date.now() + 3_600_000

describe('createKeptSources', () => {
  it('serves a settled file again without reading it while its stamp holds', () => {
    // Given
    using project = fixture()
    project.write('a.ts', 'export const a = 1')
    const file = join(project.root, 'a.ts')
    const kept = createKeptSources(later)
    expect(kept.read(file)).toBe('export const a = 1')
    using read = spyOn(fs, 'readFileSync')
    // When
    const again = kept.read(join(project.root, '.', 'a.ts'))
    // Then
    expect(again).toBe('export const a = 1')
    expect(read).not.toHaveBeenCalled()
  })

  it('reads a file again once its stamp changes', () => {
    using project = fixture()
    project.write('a.ts', 'one')
    const file = join(project.root, 'a.ts')
    const kept = createKeptSources(later)
    age(file, 1)
    expect(kept.read(file)).toBe('one')
    project.write('a.ts', 'two')
    age(file, 2)
    expect(kept.read(file)).toBe('two')
  })

  it('reads a file again that was written too recently to vouch for its stamp', () => {
    // Given: a write the file system's timestamp step leaves unseen, which
    // keeps the stamp as it was
    using project = fixture()
    project.write('a.ts', 'one')
    const file = join(project.root, 'a.ts')
    const stats = fs.statSync(file, { bigint: true })
    const written = Number(
      (stats.mtimeNs > stats.ctimeNs ? stats.mtimeNs : stats.ctimeNs) /
        1_000_000n,
    )
    let clock = written + SETTLED_MS
    const kept = createKeptSources(() => clock)
    using stat = spyOn(fs, 'statSync').mockImplementation(
      () => stats as unknown as fs.Stats,
    )
    // When: read within the step, then changed under the same stamp
    expect(kept.read(file)).toBe('one')
    stat.mockRestore()
    project.write('a.ts', 'owe')
    using frozen = spyOn(fs, 'statSync').mockImplementation(
      () => stats as unknown as fs.Stats,
    )
    // Then: the change is read
    expect(kept.read(file)).toBe('owe')
    // And once the read is long past the write, the stamp vouches for it
    clock = written + SETTLED_MS + 1
    expect(kept.read(file)).toBe('owe')
    frozen.mockRestore()
    using read = spyOn(fs, 'readFileSync')
    using held = spyOn(fs, 'statSync').mockImplementation(
      () => stats as unknown as fs.Stats,
    )
    expect(kept.read(file)).toBe('owe')
    expect(held).toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
  })

  it('does not trust a stamp from a clock ahead of its own', () => {
    using project = fixture()
    project.write('a.ts', 'one')
    const file = join(project.root, 'a.ts')
    const kept = createKeptSources(() => Date.now() - 3_600_000)
    kept.read(file)
    using read = spyOn(fs, 'readFileSync')
    expect(kept.read(file)).toBe('one')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads a file again that the watcher reports, or every file', () => {
    using project = fixture()
    project.write('a.ts', 'a')
    project.write('b.ts', 'b')
    const a = join(project.root, 'a.ts')
    const b = join(project.root, 'b.ts')
    const kept = createKeptSources(later)
    kept.read(a)
    kept.read(b)
    using read = spyOn(fs, 'readFileSync')
    kept.forget(a)
    kept.read(a)
    kept.read(b)
    expect(read.mock.calls.map(([path]) => path)).toEqual([resolve(a)])
    kept.forget()
    kept.read(a)
    kept.read(b)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('reports a file that is gone as a read does, and forgets it', () => {
    using project = fixture()
    project.write('a.ts', 'a')
    const file = join(project.root, 'a.ts')
    const kept = createKeptSources(later)
    kept.read(file)
    fs.rmSync(file)
    expect(() => kept.read(file)).toThrow(
      expect.objectContaining({ code: 'ENOENT' }),
    )
    project.write('a.ts', 'b')
    expect(kept.read(file)).toBe('b')
  })

  it('keeps only what was read since the last sweep', () => {
    using project = fixture()
    project.write('a.ts', 'a')
    project.write('b.ts', 'b')
    const a = join(project.root, 'a.ts')
    const b = join(project.root, 'b.ts')
    const kept = createKeptSources(later)
    kept.read(a)
    kept.read(b)
    kept.sweep()
    kept.read(a)
    kept.sweep()
    using read = spyOn(fs, 'readFileSync')
    kept.read(a)
    kept.read(b)
    expect(read.mock.calls.map(([path]) => path)).toEqual([resolve(b)])
  })

  it('shares what it reads with the run in progress, and reads through it', () => {
    using project = fixture()
    project.write('a.ts', 'a')
    project.write('b.ts', 'b')
    const a = join(project.root, 'a.ts')
    const b = join(project.root, 'b.ts')
    const kept = createKeptSources(later)
    const cache: SourceCache = new Map([
      [resolve(b), { stamp: stampOf(b), code: 'held' }],
    ])
    const read = withSourceCache(() => [kept.read(a), kept.read(b)], cache)
    expect(read).toEqual(['a', 'held'])
    expect(cache.get(resolve(a))).toEqual({ stamp: stampOf(a), code: 'a' })
  })

  it('parses code again only once it changes', () => {
    using project = fixture()
    project.write('a.ts', "import { b } from './b'")
    const file = join(project.root, 'a.ts')
    const kept = createKeptSources(later)
    const code = kept.read(file)
    const list = kept.importedSpecifiers(file, code)
    expect(list).toEqual(['./b'])
    expect(kept.importedSpecifiers(file, code)).toBe(list)
    // Other code, or the same under another name, is parsed as given
    expect(kept.importedSpecifiers(file, "import './c'")).toEqual(['./c'])
    expect(kept.importedSpecifiers(file, code)).toBe(list)
    const named = kept.importedSpecifiers(`${file}x`, code)
    expect(named).toEqual(importedSpecifiers(`${file}x`, code))
    expect(kept.importedSpecifiers(`${file}x`, code)).not.toBe(named)
  })
})

function stampOf(path: string) {
  const { mtimeNs, ctimeNs, size } = fs.statSync(path, { bigint: true })
  return `${mtimeNs}:${ctimeNs}:${size}`
}
