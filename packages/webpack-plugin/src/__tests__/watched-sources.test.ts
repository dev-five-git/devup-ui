import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import type { Compiler } from 'webpack'

import {
  createWatchedSources,
  watchedCode,
  watcherIgnores,
  watcherOptions,
} from '../watched-sources'

let root: string
let a: string
let b: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-watched-'))
  a = join(root, 'a.tsx')
  b = join(root, 'b.tsx')
  writeFileSync(a, 'a1')
  writeFileSync(b, 'b1')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

/** Write both files anew behind the sources' back */
function rewrite() {
  writeFileSync(a, 'a2')
  writeFileSync(b, 'b2')
}

describe('watcherIgnores', () => {
  it('ignores nothing without the option', () => {
    expect(watcherIgnores(undefined)?.('/x/node_modules/y.js')).toBe(false)
  })

  it('matches a regular expression against the path with slashes', () => {
    const ignores = watcherIgnores(/\/node_modules\//)!
    expect(ignores('C:\\x\\node_modules\\y.js')).toBe(true)
    expect(ignores('C:\\x\\src\\y.js')).toBe(false)
  })

  it('cannot tell globs', () => {
    expect(watcherIgnores('**/node_modules')).toBeUndefined()
    expect(watcherIgnores(['**/node_modules'])).toBeUndefined()
  })
})

describe('watcherOptions', () => {
  it("tells the options only of webpack's own watcher", () => {
    class NodeWatchFileSystem {}
    class IgnoringWatchFileSystem {}
    const watchOptions = { ignored: /x/ }
    const of = (watchFileSystem: object | null, watching?: object) =>
      watcherOptions({
        watchFileSystem,
        watching: watching as Compiler['watching'],
      } as Pick<Compiler, 'watchFileSystem' | 'watching'>)
    expect(of(new NodeWatchFileSystem(), { watchOptions })).toBe(watchOptions)
    expect(of(new NodeWatchFileSystem())).toBeUndefined()
    expect(of(new IgnoringWatchFileSystem(), { watchOptions })).toBeUndefined()
    expect(of(null, { watchOptions })).toBeUndefined()
  })
})

describe('watchedCode', () => {
  it('keeps the code of the watched files named as resolved', () => {
    const read = new Map([
      [a, 'a1'],
      [b, 'b1'],
    ])
    expect(watchedCode(read, [a, join(root, 'c.tsx')], () => false)).toEqual(
      new Map([[a, 'a1']]),
    )
    expect(watchedCode(read, [a, b], (path) => path === b)).toEqual(
      new Map([[a, 'a1']]),
    )
    expect(watchedCode(read, [`${root}/./a.tsx`], () => false).size).toBe(0)
  })
})

describe('createWatchedSources', () => {
  it('reads the files the watcher reports unchanged only once', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    expect([sources.read(a), sources.read(b)]).toEqual(['a1', 'b1'])
    sources.watched([a, b], {})
    rewrite()
    sources.changed(new Set([b]), new Set())
    // The watcher reports `a` unchanged: what was read stands
    expect([sources.read(a), sources.read(b)]).toEqual(['a1', 'b2'])
    sources.watched([a, b], {})
    sources.changed(new Set(), new Set())
    expect([sources.read(a), sources.read(b)]).toEqual(['a1', 'b2'])
  })

  it('reads a removed file again', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.watched([a], {})
    rmSync(a)
    sources.changed(new Set(), new Set([a]))
    expect(() => sources.read(a)).toThrow()
  })

  it('reads every file again when the change set is unknown', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.read(b)
    sources.watched([a, b], {})
    rewrite()
    sources.changed(new Set(), undefined)
    expect([sources.read(a), sources.read(b)]).toEqual(['a2', 'b2'])
  })

  it('reads every file again once told to forget', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.watched([a], {})
    rewrite()
    sources.changed(new Set(), new Set())
    sources.forget()
    expect(sources.read(a)).toBe('a2')
  })

  it('reads the files the last compilation does not depend on', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.read(b)
    sources.watched([a], {})
    rewrite()
    sources.changed(new Set(), new Set())
    expect([sources.read(a), sources.read(b)]).toEqual(['a1', 'b2'])
  })

  it('keeps nothing when the watch options are unknown or cannot be told', () => {
    for (const options of [undefined, { ignored: '**/x' }]) {
      const sources = createWatchedSources()
      sources.changed(undefined, undefined)
      sources.read(a)
      sources.watched([a], options)
      writeFileSync(a, `${options}`)
      sources.changed(new Set(), new Set())
      expect(sources.read(a)).toBe(`${options}`)
    }
  })

  it('keeps nothing of a compilation no watch run started', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.watched([a], {})
    // A one-shot run of the same compiler ends
    sources.watched([a], {})
    rewrite()
    sources.changed(new Set(), new Set())
    expect(sources.read(a)).toBe('a2')
  })

  it('keeps nothing a run restarted before its compilation ended read', () => {
    const sources = createWatchedSources()
    sources.changed(undefined, undefined)
    sources.read(a)
    sources.watched([a], {})
    sources.changed(new Set(), new Set())
    sources.read(b)
    // The watcher watches `b` for no compilation yet, so reports nothing
    writeFileSync(b, 'b2')
    sources.changed(new Set(), new Set())
    expect([sources.read(a), sources.read(b)]).toEqual(['a1', 'b2'])
  })
})
