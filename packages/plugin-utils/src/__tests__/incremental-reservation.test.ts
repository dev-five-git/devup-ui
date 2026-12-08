import { describe, expect, it } from 'bun:test'

import {
  changedModules,
  engineEpoch,
  recordResolutions,
  type ResolutionLog,
  rowsReading,
  sameShape,
  touchEngine,
} from '../incremental-reservation'
import type { ReservationInventory } from '../reservation-discovery'
import type { CommittedRows } from '../shared-slots'

describe('engine epoch', () => {
  it('counts the changes of each engine on its own', () => {
    // Given
    const engine = {}
    const other = {}
    // When
    const before = engineEpoch(engine)
    touchEngine(engine)
    touchEngine(engine)
    // Then
    expect(before).toBe(0)
    expect(engineEpoch(engine)).toBe(2)
    expect(engineEpoch(other)).toBe(0)
  })
})

type Resolution = ReturnType<Parameters<typeof changedModules>[1]>

function logOf(
  ...entries: [
    specifier: string,
    importer: string,
    resolution: Resolution | false,
  ][]
): ResolutionLog {
  return new Map(
    entries.map((entry) => [JSON.stringify(entry.slice(0, 2)), entry]),
  )
}

const module = (path: string, code: string) => ({ path, code })

describe('changedModules', () => {
  it('names the modules whose source changed and records what resolves now', () => {
    // Given
    const log = logOf(
      ['./a', 'src/X.tsx', module('src/a.ts', 'old')],
      ['./b', 'src/X.tsx', module('src/b.ts', 'same')],
      ['./none', 'src/X.tsx', undefined],
      ['./null', 'src/X.tsx', null],
      ['./bad', 'src/X.tsx', false],
    )
    const now: Record<string, Resolution> = {
      './a': module('src/a.ts', 'new'),
      './b': module('src/b.ts', 'same'),
      './none': null,
      './null': undefined,
    }
    const fresh: ResolutionLog = new Map()
    // When
    const changed = changedModules(
      log,
      (specifier) => {
        if (specifier === './bad') throw new Error('still failing')
        return now[specifier]
      },
      fresh,
    )
    // Then
    expect(changed).toEqual(new Set(['src/a.ts']))
    expect([...fresh.values()]).toEqual([
      ['./a', 'src/X.tsx', module('src/a.ts', 'new')],
      ['./b', 'src/X.tsx', module('src/b.ts', 'same')],
      ['./none', 'src/X.tsx', null],
      ['./null', 'src/X.tsx', undefined],
      ['./bad', 'src/X.tsx', false],
    ])
  })

  it.each([
    ['another module', module('src/a.ts', 'x'), module('src/c.ts', 'x')],
    ['no module', module('src/a.ts', 'x'), null],
    ['a module', null, module('src/a.ts', 'x')],
    ['an error', null, 'throw'],
    ['no error', false, null],
  ] as const)(
    'gives up once an import resolves to %s',
    (_, previous, current) => {
      // Given
      const log = logOf(['./a', 'src/X.tsx', previous])
      // When
      const changed = changedModules(
        log,
        () => {
          if (current === 'throw') throw new Error('now failing')
          return current
        },
        new Map(),
      )
      // Then
      expect(changed).toBeUndefined()
    },
  )
})

function inventory(
  sources: Record<string, string>,
  imports: Record<string, Record<string, string>> = {},
  extra: Partial<ReservationInventory> = {},
): ReservationInventory {
  return {
    inputs: [],
    dependencies: Object.keys(sources).sort(),
    packageManifests: [],
    sources: new Map(Object.entries(sources)),
    resolutions: {
      entries: [],
      imports: new Map(
        Object.entries(imports).map(([importer, targets]) => [
          importer,
          new Map(Object.entries(targets)),
        ]),
      ),
    },
    ...extra,
  }
}

function rows(
  sources: Record<string, string>,
  imports: Record<string, Record<string, string>> = {},
  extra: Partial<ReservationInventory> = {},
  cssDir = './df',
): CommittedRows {
  return {
    inventory: inventory(sources, imports, extra),
    rows: Object.entries(sources)
      .filter(([path]) => path.endsWith('.tsx'))
      .map(([path, code]) => [path.slice(1), code, cssDir] as const),
  }
}

describe('sameShape', () => {
  const sources = { '/A.tsx': 'a', '/B.tsx': 'b', '/t.ts': 't' }
  const imports = { '/A.tsx': { './t': '/t.ts' } }
  const base = rows(sources, imports)

  it('lets the sources alone differ', () => {
    expect(
      sameShape(
        rows({ '/A.tsx': 'A', '/B.tsx': 'B', '/t.ts': 'T' }, imports),
        base,
      ),
    ).toBe(true)
  })

  it.each([
    ['a row more', rows({ ...sources, '/C.tsx': 'c' }, imports)],
    [
      'a row renamed',
      rows({ '/A.tsx': 'a', '/Z.tsx': 'b', '/t.ts': 't' }, imports),
    ],
    ['another CSS directory', rows(sources, imports, {}, './other')],
    ['another file read', rows(sources, imports, { dependencies: ['/x.ts'] })],
    [
      'another package manifest',
      rows(sources, imports, { packageManifests: ['/package.json'] }),
    ],
    [
      'another entry',
      rows(sources, imports, {
        resolutions: {
          entries: ['/A.tsx'],
          imports: inventory(sources, imports).resolutions.imports,
        },
      }),
    ],
    ['an importer more', rows(sources, { ...imports, '/B.tsx': {} })],
    [
      'an import more',
      rows(sources, { '/A.tsx': { './t': '/t.ts', './u': '/t.ts' } }),
    ],
    [
      'an import resolved elsewhere',
      rows(sources, { '/A.tsx': { './t': '/B.tsx' } }),
    ],
    ['an importer replaced', rows(sources, { '/B.tsx': { './t': '/t.ts' } })],
    [
      'another source read',
      rows(sources, imports, {
        sources: new Map([
          ...Object.entries(sources).slice(0, 2),
          ['/u.ts', 't'],
        ]),
      }),
    ],
    [
      'a source more',
      rows(sources, imports, {
        sources: new Map([...Object.entries(sources), ['/u.ts', 'u']]),
      }),
    ],
  ])('tells %s apart', (_, current) => {
    expect(sameShape(current, base)).toBe(false)
  })
})

describe('rowsReading', () => {
  const toId = (path: string) => path.slice(1)
  const sources = {
    '/A.tsx': 'a',
    '/B.tsx': 'b',
    '/C.tsx': 'c',
    '/D.tsx': 'd',
    '/t.ts': 't',
    '/u.ts': 'u',
  }
  const imports = { '/B.tsx': { './t': '/t.ts' }, '/t.ts': { './u': '/u.ts' } }
  const log = logOf(
    ['./c', 'D.tsx', module('C.tsx', 'c')],
    ['./missing', 'D.tsx', null],
  )

  it('picks the rows whose source changed', () => {
    const previous = rows(sources, imports)
    const current = rows({ ...sources, '/A.tsx': 'A' }, imports)
    expect(rowsReading(current, previous, new Set(), log, toId)).toEqual(
      new Set(['A.tsx']),
    )
  })

  it('picks the rows importing a changed module through the discovered imports', () => {
    const previous = rows(sources, imports)
    const current = rows({ ...sources, '/u.ts': 'U' }, imports)
    expect(rowsReading(current, previous, new Set(), log, toId)).toEqual(
      new Set(['B.tsx']),
    )
  })

  it('picks the rows importing a changed module through the resolved imports', () => {
    const previous = rows(sources, imports)
    expect(
      rowsReading(previous, previous, new Set(['C.tsx']), log, toId),
    ).toEqual(new Set(['C.tsx', 'D.tsx']))
  })

  it('picks nothing when nothing changed', () => {
    const previous = rows(sources, imports)
    expect(rowsReading(previous, previous, new Set(), log, toId)).toEqual(
      new Set(),
    )
  })
})

describe('resolutions', () => {
  const module = (path: string, code = 'export const a = 1') => ({ path, code })

  it('records what each import resolved to, an error included', () => {
    // Given
    const log: ResolutionLog = new Map()
    const failure = new Error('unreadable')
    const resolve = recordResolutions((specifier, importer) => {
      if (specifier === './broken') throw failure
      return specifier === 'missing'
        ? undefined
        : module(`${importer}:${specifier}`)
    }, log)
    // When
    expect(resolve('./a', 'src/A.tsx')).toEqual(module('src/A.tsx:./a'))
    expect(resolve('./a', 'src/A.tsx')).toEqual(module('src/A.tsx:./a'))
    expect(resolve('missing', 'src/A.tsx')).toBeUndefined()
    expect(() => resolve('./broken', 'src/A.tsx')).toThrow(failure)
    // Then: once per import
    expect([...log.values()]).toEqual([
      ['./a', 'src/A.tsx', module('src/A.tsx:./a')],
      ['missing', 'src/A.tsx', undefined],
      ['./broken', 'src/A.tsx', false],
    ])
  })
})
