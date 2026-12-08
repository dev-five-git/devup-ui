import { describe, expect, it } from 'bun:test'

import {
  createStructureTracker,
  movedFiles,
  structureSignature,
} from '../dev-structure'
import type { ReservationInventory } from '../reservation-discovery'

const PKG = '@devup-ui/react'

function inventory({
  sources = { '/p/src/a.tsx': "import './b'", '/p/src/b.tsx': '' },
  inputs = ['/p/src/a.tsx'],
  entries = [] as string[],
  imports = { '/p/src/a.tsx': { './b': '/p/src/b.tsx' } } as Record<
    string,
    Record<string, string>
  >,
}: {
  sources?: Record<string, string>
  inputs?: string[]
  entries?: string[]
  imports?: Record<string, Record<string, string>>
} = {}): ReservationInventory {
  return {
    inputs: inputs.map((filename) => ({
      physicalPath: filename,
      filename,
      code: sources[filename] ?? '',
    })),
    dependencies: Object.keys(sources),
    packageManifests: [],
    sources: new Map(Object.entries(sources)),
    resolutions: {
      entries,
      imports: new Map(
        Object.entries(imports).map(([importer, targets]) => [
          importer,
          new Map(Object.entries(targets)),
        ]),
      ),
    },
  }
}

describe('structureSignature', () => {
  it('tells what a file imports, in any order, and the packages it names', () => {
    const a = "import './a'\nimport './b'\nexport const x = 1"
    const b = "import './b'\nimport './a'\nexport const x = 2"
    expect(structureSignature('x.tsx', a, [PKG])).toBe(
      structureSignature('x.tsx', b, [PKG]),
    )
    expect(structureSignature('x.tsx', a, [PKG])).not.toBe(
      structureSignature('x.tsx', "import './a'", [PKG]),
    )
    expect(structureSignature('x.tsx', 'const a = 1', [PKG])).not.toBe(
      structureSignature('x.tsx', `const a = '${PKG}'`, [PKG]),
    )
    // A dynamic import is not a static one
    expect(structureSignature('x.tsx', "import('./a')", [PKG])).not.toBe(
      structureSignature('x.tsx', "import './a'", [PKG]),
    )
  })
})

describe('createStructureTracker', () => {
  const tracker = () => createStructureTracker(() => [PKG])

  it('differs from nothing at first, and not for a content edit', () => {
    const structure = tracker()
    expect(structure.changed(inventory())).toBe(false)
    expect(structure.changed(inventory())).toBe(false)
    expect(
      structure.changed(
        inventory({
          sources: {
            '/p/src/a.tsx': "import './b'\nexport const x = 2",
            '/p/src/b.tsx': '',
          },
        }),
      ),
    ).toBe(false)
  })

  it('tells files added, deleted or renamed, rows and resolutions that change', () => {
    const cases: Parameters<typeof inventory>[0][] = [
      // Added
      {
        sources: { '/p/src/a.tsx': "import './b'", '/p/src/b.tsx': '', c: '' },
      },
      // Renamed
      { sources: { '/p/src/a.tsx': "import './b'", '/p/src/c.tsx': '' } },
      // Another file reserved
      { inputs: ['/p/src/a.tsx', '/p/src/b.tsx'] },
      { inputs: ['/p/src/b.tsx'] },
      // Another entry
      { entries: ['/p/src/a.tsx'] },
      // An import resolved elsewhere, a new importer, a new import
      { imports: { '/p/src/a.tsx': { './b': '/p/src/c.tsx' } } },
      { imports: { '/p/src/b.tsx': { './b': '/p/src/b.tsx' } } },
      {
        imports: {
          '/p/src/a.tsx': { './b': '/p/src/b.tsx', './c': '/p/src/c.tsx' },
        },
      },
      {
        imports: {
          '/p/src/a.tsx': { './b': '/p/src/b.tsx' },
          '/p/src/b.tsx': {},
        },
      },
    ]
    for (const change of cases) {
      const structure = tracker()
      structure.changed(inventory())
      expect({ change, changed: structure.changed(inventory(change)) }).toEqual(
        { change, changed: true },
      )
    }
    // An entry resolved elsewhere
    const structure = tracker()
    structure.changed(inventory({ entries: ['/p/src/a.tsx'] }))
    expect(structure.changed(inventory({ entries: ['/p/src/b.tsx'] }))).toBe(
      true,
    )
  })

  it('tells a file that imports or names another package', () => {
    const structure = tracker()
    structure.changed(inventory())
    expect(
      structure.changed(
        inventory({
          sources: { '/p/src/a.tsx': "import './b'", '/p/src/b.tsx': PKG },
        }),
      ),
    ).toBe(true)
    // Compared with the last one from then on
    expect(
      structure.changed(
        inventory({
          sources: {
            '/p/src/a.tsx': "import('./b')",
            '/p/src/b.tsx': PKG,
          },
        }),
      ),
    ).toBe(true)
  })

  it('forgets the files gone', () => {
    const structure = tracker()
    structure.changed(inventory({ sources: { '/p/src/x.tsx': '' } }))
    expect(
      structure.changed(inventory({ sources: { '/p/src/x.tsx': 'x' } })),
    ).toBe(false)
    expect(structure.changed(inventory({ sources: {} }))).toBe(true)
    expect(
      structure.changed(inventory({ sources: { '/p/src/x.tsx': 'y' } })),
    ).toBe(true)
  })
})

describe('movedFiles', () => {
  it('lists the files moved to another bucket and the roots that start or stop sharing', () => {
    expect(
      movedFiles(
        { 'a.tsx': 'page.tsx', 'g.tsx': '@global', 'm.tsx': 'r.tsx' },
        { 'a.tsx': 'w.tsx', 'g.tsx': '@global', 'n.tsx': 'r.tsx' },
      ),
    ).toEqual(new Set(['a.tsx', 'm.tsx', 'n.tsx', 'page.tsx', 'w.tsx']))
    expect(movedFiles({ 'a.tsx': 'p.tsx' }, { 'a.tsx': 'p.tsx' })).toEqual(
      new Set(),
    )
  })
})
