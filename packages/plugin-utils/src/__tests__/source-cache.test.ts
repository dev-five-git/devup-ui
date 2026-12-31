import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { listSourceFiles, prefetchSourceFiles } from '../import-graph'
import {
  fileStamp,
  prefetchSources,
  readSource,
  type SourceCache,
  withSourceCache,
} from '../source-cache'

describe('readSource', () => {
  let dir: string
  let file: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'devup-ui-source-cache-'))
    file = join(dir, 'a.tsx')
    writeFileSync(file, 'on disk')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  /** A cache already holding `code` for the file as it is now */
  function holding(code: string): SourceCache {
    return new Map([[resolve(file), { stamp: fileStamp(file) ?? '', code }]])
  }

  it('reads the disk outside a cache', () => {
    expect(readSource(file)).toBe('on disk')
    expect(globalThis.__devupSourceCache).toBeUndefined()
  })

  it('serves an unchanged file from the cache, under any spelling of its path', () => {
    // Given
    const cache = holding('cached')
    // When
    const read = withSourceCache(
      () => [readSource(file), readSource(join(dir, '.', 'a.tsx'))],
      cache,
    )
    // Then
    expect(read).toEqual(['cached', 'cached'])
  })

  it('checks each source once per synchronous snapshot, including nested reads', () => {
    const cache: SourceCache = new Map()
    withSourceCache(
      () => {
        expect(readSource(file)).toBe('on disk')
        writeFileSync(file, 'next version')
        expect(withSourceCache(() => readSource(file), new Map())).toBe(
          'on disk',
        )
      },
      cache,
      { snapshot: true },
    )
    expect(
      withSourceCache(() => readSource(file), cache, { snapshot: true }),
    ).toBe('next version')
  })

  it('retries missing files and releases the snapshot after an error', () => {
    const cache: SourceCache = new Map()
    rmSync(file)
    expect(() =>
      withSourceCache(
        () => {
          expect(() => readSource(file)).toThrow()
          writeFileSync(file, 'created')
          expect(readSource(file)).toBe('created')
          throw new Error('stop')
        },
        cache,
        { snapshot: true },
      ),
    ).toThrow('stop')
    writeFileSync(file, 'after failure')
    expect(withSourceCache(() => readSource(file), cache)).toBe('after failure')
  })

  it('reads a changed file again and keeps it', () => {
    // Given
    const cache = holding('stale')
    // When
    writeFileSync(file, 'changed text')
    // Then
    expect(withSourceCache(() => readSource(file), cache)).toBe('changed text')
    expect(cache.get(resolve(file))).toEqual({
      stamp: fileStamp(file) ?? '',
      code: 'changed text',
    })
  })

  it('reads a file once into an empty cache', () => {
    const cache: SourceCache = new Map()
    expect(withSourceCache(() => readSource(file), cache)).toBe('on disk')
    expect(cache.get(resolve(file))?.code).toBe('on disk')
  })

  it('keeps the first read with the stamp a later run checks it by', () => {
    // Given
    const cache: SourceCache = new Map()
    // When
    withSourceCache(() => readSource(file), cache, { snapshot: true })
    // Then
    expect(cache.get(resolve(file))).toEqual({
      stamp: fileStamp(file)!,
      code: 'on disk',
    })
  })

  it('reports a path that holds no source', () => {
    const cache: SourceCache = new Map()
    expect(() => withSourceCache(() => readSource(dir), cache)).toThrow()
    expect(cache.size).toBe(0)
  })

  it('reports a deleted file and forgets it', () => {
    // Given
    const cache = holding('cached')
    // When
    rmSync(file)
    // Then
    expect(() => withSourceCache(() => readSource(file), cache)).toThrow()
    expect(cache.size).toBe(0)
  })

  it('keeps the outer cache in a nested run and restores none after', () => {
    // Given
    const outer: SourceCache = new Map()
    const inner: SourceCache = new Map()
    // When
    withSourceCache(() => withSourceCache(() => readSource(file), inner), outer)
    // Then
    expect(outer.size).toBe(1)
    expect(inner.size).toBe(0)
    expect(globalThis.__devupSourceCache).toBeUndefined()
  })

  it('restores the outer cache when the run throws', () => {
    expect(() =>
      withSourceCache(() => {
        throw new Error('boom')
      }, new Map()),
    ).toThrow('boom')
    expect(globalThis.__devupSourceCache).toBeUndefined()
  })

  it('stamps no missing file', () => {
    expect(fileStamp(join(dir, 'missing.tsx'))).toBeUndefined()
  })

  it('stamps no file whose path cannot be read', () => {
    // Not a missing file: the path itself is refused
    expect(fileStamp(join(dir, 'a\0b.tsx'))).toBeUndefined()
  })
})

describe('prefetchSources', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'devup-ui-prefetch-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('caches each file as readSource would, so it is not read again', async () => {
    // Given
    const a = join(dir, 'a.tsx')
    const b = join(dir, 'b.tsx')
    writeFileSync(a, 'a text')
    writeFileSync(b, 'b text')
    const cache: SourceCache = new Map()
    // When
    await prefetchSources([a, join(dir, '.', 'b.tsx')], cache)
    // Then
    expect(cache).toEqual(
      new Map([
        [resolve(a), { stamp: fileStamp(a) ?? '', code: 'a text' }],
        [resolve(b), { stamp: fileStamp(b) ?? '', code: 'b text' }],
      ]),
    )
    rmSync(a)
    writeFileSync(b, 'b changed')
    expect(() => withSourceCache(() => readSource(a), cache)).toThrow()
    expect(withSourceCache(() => readSource(b), cache)).toBe('b changed')
  })

  it('caches nothing for a path it cannot read', async () => {
    // Given
    const directory = join(dir, 'dir.tsx')
    mkdirSync(directory)
    const cache: SourceCache = new Map()
    // When
    await prefetchSources([join(dir, 'missing.tsx'), directory], cache)
    // Then
    expect(cache.size).toBe(0)
  })

  it('reads the files listSourceFiles lists under each root, once', async () => {
    // Given
    const write = (path: string) => {
      mkdirSync(join(dir, path, '..'), { recursive: true })
      writeFileSync(join(dir, path), path)
    }
    for (const path of [
      'src/a.tsx',
      'src/nested/b.ts',
      'src/a.test.tsx',
      'src/notes.md',
      'src/node_modules/pkg/c.ts',
      'src/.cache/d.ts',
      'app/e.jsx',
    ])
      write(path)
    const roots = ['src', 'app'].map((root) => join(dir, root))
    const cache: SourceCache = new Map()
    // When
    await prefetchSourceFiles(
      [...roots, join(dir, 'src'), join(dir, 'missing')],
      cache,
    )
    // Then
    const listed = roots.flatMap((root) => listSourceFiles(root))
    expect(listed).toHaveLength(3)
    expect([...cache.keys()].sort()).toEqual(listed.sort())
    for (const file of listed)
      expect(cache.get(file)).toEqual({
        stamp: fileStamp(file) ?? '',
        code: readSource(file),
      })
  })
})
