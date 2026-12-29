import { join } from 'node:path'

import { expect, it, spyOn } from 'bun:test'

import {
  buildCanonicalMap,
  buildStaticImportGraph,
  computeFileReach,
  computeFileRoutes,
} from '../import-graph'
import { fixture } from './reservation-fixture'

it('visits a shared cycle only until its files are global, without losing route IDs', () => {
  // Given four pages sharing a cycle through both a direct import and a layout.
  using project = fixture()
  const srcDir = project.root
  for (const name of ['a', 'b', 'c', 'd'])
    project.write(`app/${name}/page.tsx`, "import '../../shared'")
  project.write('app/layout.tsx', "import '../shared'; import '../shell'")
  project.write('shared.ts', "import './cycle'")
  project.write('cycle.ts', "import './shared'")
  project.write('shell.ts', 'export {}')
  const graph = buildStaticImportGraph(srcDir)
  const opts = { srcDir, cwd: srcDir, graph }
  const shared = join(srcDir, 'shared.ts')
  using read = spyOn(graph.staticImports, 'get')

  // When two different pages suffice, a cycle or layout cannot vote twice.
  const buckets = buildCanonicalMap({ ...opts, hoistV: 2 })

  // Then only the first two pages need to expand the shared imports.
  expect(read.mock.calls.filter(([file]) => file === shared)).toHaveLength(2)
  for (const file of ['shared.ts', 'cycle.ts', 'shell.ts', 'app/layout.tsx'])
    expect(buckets[file]).toBe('@global')
  const routes = computeFileRoutes(opts)
  expect(Object.keys(routes).slice(0, 5)).toEqual([
    'app/a/page.tsx',
    'shared.ts',
    'cycle.ts',
    'app/layout.tsx',
    'shell.ts',
  ])
  expect(routes['cycle.ts']).toEqual([0, 1, 2, 3])
  expect(routes['shell.ts']).toEqual([0, 1, 2, 3])
  expect(
    computeFileReach({
      ...opts,
      entries: ['app/d/page.tsx', 'app/a/page.tsx'],
    })['shared.ts'],
  ).toEqual([0, 1])
  expect(
    computeFileReach({ ...opts, entries: ['app/a/page.tsx'] })['cycle.ts'],
  ).toEqual([0])
})

it('keeps an unreachable threshold local and counts a fractional one across pages', () => {
  // Given three routes, only two of which import a shared module.
  using project = fixture()
  const srcDir = project.root
  project.write('a/page.ts', "import '../shared'")
  project.write('b/page.ts', "import '../shared'")
  project.write('c/page.ts', 'export {}')
  project.write('shared.ts', 'export {}')
  const graph = buildStaticImportGraph(srcDir)
  // When
  const buckets = (hoistV: number) =>
    buildCanonicalMap({ srcDir, cwd: srcDir, graph, hoistV })
  // Then
  expect(buckets(0.5)).toEqual({})
  expect(buckets(1)).toEqual({})
  expect(buckets(2)).toEqual({ 'shared.ts': '@global' })
})

it('normalizes imports outside the root and across dot segments', () => {
  // Given a supplied graph with sibling paths sharing a prefix and a parent step.
  using project = fixture()
  project.write('src/index.ts', 'export {}')
  const cwd = join(project.root, 'src')
  const graph = buildStaticImportGraph(cwd)
  graph.staticImports.set(
    join(cwd, 'index.ts'),
    new Set([
      join(project.root, 'src-old', 'outside.ts'),
      join(cwd, 'lib') + '/../../shared.ts',
      join(cwd, 'lib') + '/./client.ts',
      join(cwd, '.hidden', 'inner.ts'),
    ]),
  )
  // When
  const reach = computeFileReach({ cwd, srcDir: cwd, graph })
  // Then
  expect(reach).toEqual({
    'index.ts': [0],
    '../src-old/outside.ts': [0],
    '../shared.ts': [0],
    'lib/client.ts': [0],
    '.hidden/inner.ts': [0],
  })
})
