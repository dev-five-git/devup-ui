import * as fs from 'node:fs'
import { join, relative } from 'node:path'

import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'

import {
  affectedFiles,
  createStructureTracker,
  sourceSignature,
  stampFile,
  type StructurePlan,
  watchSources,
} from '../structure'

const roots: string[] = []
function makeRoot(): string {
  // Below the working directory, as a project's sources are
  const root = fs.mkdtempSync(join(process.cwd(), '.tmp-structure-'))
  const src = join(root, 'src')
  fs.mkdirSync(src)
  roots.push(root)
  return src
}

afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true })
})

const id = (path: string) => relative(process.cwd(), path).replaceAll('\\', '/')

function plan(overrides: Partial<StructurePlan> = {}): StructurePlan {
  return {
    canonicalMap: {},
    sources: new Map(),
    compiled: new Set(),
    removed: [],
    ...overrides,
  }
}

describe('sourceSignature', () => {
  const signature = sourceSignature(['@devup-ui/react'])

  it('tells what a file imports, in any order, and the packages it names', () => {
    const a = "import './a'\nimport './b'\nexport const x = 1"
    const b = "import './b'\nimport './a'\nexport const x = 2"
    expect(signature('src/x.tsx', a)).toBe(signature('src/x.tsx', b))
    expect(signature('src/x.tsx', a)).not.toBe(
      signature('src/x.tsx', "import './a'"),
    )
    expect(signature('src/x.tsx', 'const a = 1')).not.toBe(
      signature('src/x.tsx', "const a = '@devup-ui/react'"),
    )
    // A dynamic import is not a static one
    expect(signature('src/x.tsx', "import('./a')")).not.toBe(
      signature('src/x.tsx', "import './a'"),
    )
  })

  it('reads only the names of an MDX document', () => {
    expect(signature('src/x.mdx', "import './a'")).toBe(
      signature('src/x.mdx', "import './b'"),
    )
    expect(signature('src/x.mdx', '# a')).not.toBe(
      signature('src/x.mdx', "import { Box } from '@devup-ui/react'"),
    )
  })
})

describe('affectedFiles', () => {
  it('lists the files moved to another bucket and the roots that start or stop sharing', () => {
    expect(
      affectedFiles(
        { 'a.tsx': 'page.tsx', 'g.tsx': '@global', 'm.tsx': 'r.tsx' },
        { 'a.tsx': 'w.tsx', 'g.tsx': '@global', 'n.tsx': 'r.tsx' },
      ),
    ).toEqual(new Set(['a.tsx', 'm.tsx', 'n.tsx', 'page.tsx', 'w.tsx']))
    expect(affectedFiles({ 'a.tsx': 'p.tsx' }, { 'a.tsx': 'p.tsx' })).toEqual(
      new Set(),
    )
  })
})

describe('stampFile', () => {
  it('names one file per source in the stamp directory', () => {
    const stamp = stampFile('stamps', 'src/a.tsx')
    expect(stamp).toBe(stampFile('stamps', 'src/a.tsx'))
    expect(stamp).not.toBe(stampFile('stamps', 'src/b.tsx'))
    expect(stamp).toMatch(/^stamps[\\/][0-9a-f]{16}\.stamp$/)
  })
})

describe('createStructureTracker', () => {
  const signature = sourceSignature([])

  function tracker(root: string, initial: StructurePlan, next = initial) {
    const planAgain = mock(() => next)
    const reserve = mock()
    const structure = createStructureTracker({
      root,
      initial,
      plan: planAgain,
      reserve,
      signature,
    })
    return { structure, planAgain, reserve }
  }

  it('plans again before a file whose imports changed is extracted', () => {
    const root = makeRoot()
    const a = id(join(root, 'a.tsx'))
    const { structure, planAgain } = tracker(
      root,
      plan({ sources: new Map([[a, "import './b'"]]) }),
      plan({ canonicalMap: { [a]: 'p.tsx' }, sources: new Map() }),
    )
    // The same code, or other code importing the same: nothing to plan
    expect(structure.check(a, "import './b'")).toBeUndefined()
    expect(structure.check(a, "import './b'\nconst x = 1")).toBeUndefined()
    expect(structure.check(a, "import './b'\nconst x = 1")).toBeUndefined()
    expect(planAgain).not.toHaveBeenCalled()
    expect(structure.check(a, "import './c'")).toEqual(new Set([a, 'p.tsx']))
    expect(planAgain).toHaveBeenCalledTimes(1)
    expect(structure.canonicalMap).toEqual({ [a]: 'p.tsx' })
  })

  it('plans again for a file the plan never read', () => {
    const root = makeRoot()
    const { structure, planAgain } = tracker(root, plan())
    expect(structure.check(id(join(root, 'new.tsx')), '')).toEqual(new Set())
    expect(planAgain).toHaveBeenCalledTimes(1)
  })

  it('leaves out what the graph does not read', () => {
    const root = makeRoot()
    const { structure, planAgain } = tracker(root, plan())
    // Compiled MDX, a stylesheet, a package, a file outside the graph
    expect(structure.check(id(join(root, 'a.mdx')), '')).toBeUndefined()
    expect(structure.check(id(join(root, 'a.css')), '')).toBeUndefined()
    expect(
      structure.check(id(join(root, 'node_modules/p/a.tsx')), ''),
    ).toBeUndefined()
    expect(structure.check(id(join(root, '../a.tsx')), '')).toBeUndefined()
    expect(planAgain).not.toHaveBeenCalled()
  })

  describe('changed', () => {
    function setUp(initial: Record<string, string>, compiled: string[] = []) {
      const root = makeRoot()
      const sources = new Map<string, string>()
      for (const [name, code] of Object.entries(initial)) {
        fs.mkdirSync(join(root, name, '..'), { recursive: true })
        fs.writeFileSync(join(root, name), code)
        sources.set(id(join(root, name)), code)
      }
      const removed = id(join(root, 'gone.tsx'))
      const next = plan({ removed: [removed] })
      const made = tracker(
        root,
        plan({
          sources,
          compiled: new Set(compiled.map((n) => id(join(root, n)))),
        }),
        next,
      )
      return { root, ...made }
    }
    const changes = (...entries: [string, boolean][]) => new Map(entries)

    it('plans again when a file comes, goes or moves', () => {
      const { root, structure, planAgain } = setUp({ 'a.tsx': '' })
      fs.writeFileSync(join(root, 'b.tsx'), '')
      expect(structure.changed(changes([join(root, 'b.tsx'), true]))).toEqual(
        new Set(),
      )
      fs.rmSync(join(root, 'b.tsx'))
      // Gone, but never read: nothing to plan
      expect(
        structure.changed(changes([join(root, 'b.tsx'), true])),
      ).toBeUndefined()
      // Back to the first plan's sources for the rest
      expect(planAgain).toHaveBeenCalledTimes(1)
    })

    it('plans again when a file the plan read is gone, or the directory holding it', () => {
      const { root, structure, planAgain } = setUp({ 'd/a.tsx': '' })
      fs.rmSync(join(root, 'd'), { recursive: true })
      expect(structure.changed(changes([join(root, 'd'), true]))).toEqual(
        new Set(),
      )
      expect(planAgain).toHaveBeenCalledTimes(1)
    })

    it('plans again for a directory moved in, not for one whose files change', () => {
      const { root, structure, planAgain } = setUp({ 'a.tsx': '' })
      fs.mkdirSync(join(root, 'd'))
      expect(
        structure.changed(changes([join(root, 'd'), false])),
      ).toBeUndefined()
      expect(planAgain).not.toHaveBeenCalled()
      expect(structure.changed(changes([join(root, 'd'), true]))).toEqual(
        new Set(),
      )
      expect(planAgain).toHaveBeenCalledTimes(1)
    })

    it('leaves out files the plan does not read', () => {
      const { root, structure, planAgain, reserve } = setUp({ 'a.tsx': '' })
      fs.writeFileSync(join(root, 'a.css'), '')
      fs.mkdirSync(join(root, 'node_modules'))
      fs.writeFileSync(join(root, 'node_modules/b.tsx'), '')
      expect(
        structure.changed(
          changes(
            [join(root, 'a.css'), true],
            [join(root, 'node_modules/b.tsx'), true],
            [join(root, '../outside.tsx'), true],
          ),
        ),
      ).toBeUndefined()
      expect(planAgain).not.toHaveBeenCalled()
      expect(reserve).not.toHaveBeenCalled()
    })

    it('leaves a file a loader extracts to `check`', () => {
      const { root, structure, planAgain } = setUp({ 'a.tsx': '' }, ['a.tsx'])
      structure.extracted(id(join(root, 'a.tsx')))
      fs.writeFileSync(join(root, 'a.tsx'), "import './b'")
      expect(
        structure.changed(changes([join(root, 'a.tsx'), false])),
      ).toBeUndefined()
      expect(planAgain).not.toHaveBeenCalled()
    })

    it('reserves again for a file no loader extracts, and plans again when its imports change', () => {
      const { root, structure, planAgain, reserve } = setUp(
        { 'a.tsx': '', 'b.mdx': '# b' },
        ['a.tsx'],
      )
      // Compiled by no loader yet
      const a = join(root, 'a.tsx')
      expect(structure.changed(changes([a, false]))).toBeUndefined()
      expect(reserve).not.toHaveBeenCalled()
      fs.writeFileSync(a, 'const x = 1')
      expect(structure.changed(changes([a, false]))).toBeUndefined()
      expect(reserve).toHaveBeenCalledTimes(1)
      // An MDX document's content is not reserved
      fs.writeFileSync(join(root, 'b.mdx'), '# c')
      expect(
        structure.changed(changes([join(root, 'b.mdx'), false])),
      ).toBeUndefined()
      expect(reserve).toHaveBeenCalledTimes(1)
      fs.writeFileSync(a, "import './c'")
      expect(structure.changed(changes([a, false]))).toEqual(new Set())
      expect(planAgain).toHaveBeenCalledTimes(1)
    })

    it('forgets the files a plan removed', () => {
      const { root, structure, planAgain } = setUp({ 'gone.tsx': '' }, [
        'gone.tsx',
      ])
      const gone = id(join(root, 'gone.tsx'))
      structure.extracted(gone)
      expect(structure.check(gone, "import './x'")).toEqual(new Set())
      // Read again, it is no longer left to `check`
      fs.writeFileSync(join(root, 'gone.tsx'), "import './y'")
      expect(
        structure.changed(changes([join(root, 'gone.tsx'), false])),
      ).toEqual(new Set())
      expect(planAgain).toHaveBeenCalledTimes(2)
    })
  })
})

describe('watchSources', () => {
  const waitFor = async (check: () => boolean) => {
    const until = Date.now() + 5000
    while (!check()) {
      if (Date.now() > until) throw new Error('timed out')
      await new Promise((r) => setTimeout(r, 20))
    }
  }

  it('hands over the files that change in batches, outside the skipped directories', async () => {
    const root = makeRoot()
    fs.mkdirSync(join(root, 'app'))
    fs.mkdirSync(join(root, 'node_modules'))
    fs.mkdirSync(join(root, 'df'))
    const seen = new Map<string, boolean>()
    const stop = watchSources(root, [join(root, 'df')], (paths) => {
      for (const [path, moved] of paths) seen.set(path, moved)
    })
    await new Promise((r) => setTimeout(r, 100))
    fs.writeFileSync(join(root, 'node_modules/a.tsx'), '')
    fs.writeFileSync(join(root, 'df/a.tsx'), '')
    fs.writeFileSync(join(root, 'app/a.tsx'), '')
    await waitFor(() => seen.has(join(root, 'app/a.tsx')))
    expect(seen.get(join(root, 'app/a.tsx'))).toBe(true)
    // A directory made at the top is watched from then on
    fs.mkdirSync(join(root, 'lib'))
    await waitFor(() => seen.has(join(root, 'lib')))
    await new Promise((r) => setTimeout(r, 100))
    fs.writeFileSync(join(root, 'lib/b.tsx'), '')
    await waitFor(() => seen.has(join(root, 'lib/b.tsx')))
    // A file at the top, deleted
    fs.writeFileSync(join(root, 'c.tsx'), '')
    await waitFor(() => seen.has(join(root, 'c.tsx')))
    fs.rmSync(join(root, 'c.tsx'))
    await new Promise((r) => setTimeout(r, 100))
    expect([...seen.keys()].some((path) => path.includes('node_modules'))).toBe(
      false,
    )
    expect(seen.has(join(root, 'df/a.tsx'))).toBe(false)
    stop()
    seen.clear()
    fs.writeFileSync(join(root, 'app/d.tsx'), '')
    await new Promise((r) => setTimeout(r, 100))
    expect(seen.size).toBe(0)
  })

  it('stops a pending batch and gives up on what it cannot watch', async () => {
    const root = makeRoot()
    const onChange = mock()
    const stop = watchSources(root, [], onChange)
    fs.writeFileSync(join(root, 'a.tsx'), '')
    await new Promise((r) => setTimeout(r, 5))
    stop()
    await new Promise((r) => setTimeout(r, 100))
    expect(onChange).not.toHaveBeenCalled()
    // Nothing to watch: no error
    watchSources(join(root, 'missing'), [], onChange)()
  })

  it('leaves out events without a name and drops a watcher that fails', () => {
    const listeners: ((event: string, name: string | null) => void)[] = []
    const errors: (() => void)[] = []
    const close = mock()
    const watchSpy = spyOn(fs, 'watch').mockImplementation(((
      _: string,
      __: object,
      listener: (event: string, name: string | null) => void,
    ) => {
      listeners.push(listener)
      return {
        close,
        unref: () => {},
        on: (_event: string, handler: () => void) => {
          errors.push(handler)
        },
      }
    }) as never)
    try {
      const root = makeRoot()
      const onChange = mock()
      const stop = watchSources(root, [], onChange)
      listeners[0]?.('change', null)
      errors[0]?.()
      expect(close).toHaveBeenCalledTimes(1)
      stop()
      expect(onChange).not.toHaveBeenCalled()
    } finally {
      watchSpy.mockRestore()
    }
  })
})
