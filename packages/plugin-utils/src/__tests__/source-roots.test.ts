import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
  buildCanonicalMap,
  buildStaticImportGraph,
  computeCompiledFiles,
  computeFileReach,
  computeFileRoutes,
  conventionalSourceRoots,
  planAtomHoist,
} from '../import-graph'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-ui-source-roots-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(files: Record<string, string>) {
  for (const [path, code] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), code)
  }
}

it('resolves a deep chain of single importers without recursion', () => {
  const files = Array.from({ length: 15000 }, (_, i) => join(root, i + '.ts'))
  const end = join(root, 'page.tsx')
  const staticImporters = new Map(
    files.map((file, i) => [file, new Set([files[i + 1] ?? end])]),
  )
  files.push(end)
  const map = buildCanonicalMap({
    cwd: root,
    srcDir: root,
    graph: {
      files,
      fileSet: new Set(files),
      staticImporters,
      staticImports: new Map(),
      dynamicImports: new Map(),
      dynamicTargets: new Set(),
    },
  })

  expect(Object.keys(map)).toHaveLength(files.length - 1)
  expect(map['0.ts']).toBe('page.tsx')
  expect(map['14999.ts']).toBe('page.tsx')
})

it('preserves each cycle member as a separate bucket for its descendants', () => {
  write({
    'a.ts': 'export const a = 1',
    'b.ts': 'export const b = 2',
    'x.ts': "import './a'; import './y'",
    'y.ts': "import './b'; import './x'",
    'one/page.tsx': "import './shared'; import('../lazy')",
    'two/page.tsx': "import '../one/shared'; import('../lazy')",
    'one/shared.ts': "import('../lazy')",
    'lazy.ts': "import './one/shared'",
    'unused.ts': 'export const unused = 3',
  })
  const options = {
    cwd: root,
    srcDir: root,
    graph: buildStaticImportGraph(root),
  }
  expect(buildCanonicalMap(options)).toEqual({ 'a.ts': 'x.ts', 'b.ts': 'y.ts' })
  expect(computeCompiledFiles(options)).toEqual([
    'lazy.ts',
    'one/page.tsx',
    'one/shared.ts',
    'two/page.tsx',
  ])
  expect(computeFileRoutes(options)['one/shared.ts']).toEqual([0, 1])
})

it('folds repeated route ids in first-seen order and counts global routes', () => {
  const map = { a: 'shared', b: 'shared', c: '@global' }
  expect(planAtomHoist(map, { a: [2, 2], b: [2] }, 1)).toBeNull()
  expect(planAtomHoist(map, { a: [2], c: [7] }, 1)).toEqual({
    threshold: 2,
    reachByBucket: { shared: [2] },
  })
  expect(planAtomHoist(map, { a: [5, 5, 3], b: [3, 2], other: [] }, 4)).toEqual(
    {
      threshold: 4,
      reachByBucket: { shared: [5, 3, 2], other: [] },
    },
  )
})

describe('conventionalSourceRoots', () => {
  it('lists src and app of every project root once', () => {
    expect(conventionalSourceRoots(root, root, join(root, 'web'))).toEqual(
      ['src', 'app', 'web/src', 'web/app'].map((dir) => join(root, dir)),
    )
  })
})

describe('buildStaticImportGraph roots', () => {
  it('links the files of several roots under one source directory', () => {
    write({
      'app/one/page.tsx': "import '../../src/shared'\n",
      'app/two/page.tsx': "import '../../src/shared'\n",
      'src/shared.tsx': 'export const shared = 1\n',
      'scripts/tool.ts': "import '../src/shared'\n",
    })
    const graph = buildStaticImportGraph(
      root,
      undefined,
      conventionalSourceRoots(root, join(root, 'src')),
    )
    expect(graph.files).toEqual(
      ['app/one/page.tsx', 'app/two/page.tsx', 'src/shared.tsx'].map((file) =>
        join(root, file),
      ),
    )
    expect([
      ...(graph.staticImporters.get(join(root, 'src/shared.tsx')) ?? []),
    ]).toEqual(
      ['app/one/page.tsx', 'app/two/page.tsx'].map((file) => join(root, file)),
    )

    // Both routes of `app` reach the shared module of `src`, so it hoists
    const options = { srcDir: root, cwd: root, graph }
    const plan = planAtomHoist(
      buildCanonicalMap(options),
      computeFileReach(options),
      2,
    )
    expect(plan?.reachByBucket['src/shared.tsx']).toEqual([0, 1])
  })
})
