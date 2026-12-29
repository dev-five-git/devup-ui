import * as fs from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it, spyOn } from 'bun:test'

import { buildStaticImportGraph } from '../import-graph'
import { fixture } from './reservation-fixture'

describe('buildStaticImportGraph', () => {
  it('reuses scanned files and probes a shared missing target only once', () => {
    // Given: two files importing the same module and the same missing one
    using project = fixture()
    project.write('shared.ts', 'export const shared = 1')
    for (const name of ['a.ts', 'b.ts'])
      project.write(
        name,
        "import { shared } from './shared'\nimport './missing'\nexport default shared",
      )
    const shared = join(project.root, 'shared.ts')
    using stat = spyOn(fs, 'statSync')
    using exists = spyOn(fs, 'existsSync')
    using read = spyOn(fs, 'readdirSync')
    // When
    const graph = buildStaticImportGraph(project.root, undefined, [
      project.root,
      project.root,
    ])
    // The directory listing already identified shared.ts as a regular file.
    expect(
      read.mock.calls.filter(([dir]) => dir === project.root),
    ).toHaveLength(1)
    expect(exists).not.toHaveBeenCalledWith(project.root)
    const looked = (name: string) =>
      stat.mock.calls.filter(([path]) => path === join(project.root, name))
        .length
    expect(looked('shared.ts')).toBe(0)
    expect(looked('missing.ts')).toBe(1)
    for (const name of ['a.ts', 'b.ts']) {
      const file = join(project.root, name)
      expect([...(graph.staticImports.get(file) ?? [])]).toEqual([shared])
      expect([...(graph.unresolvedImports.get(file) ?? [])]).toEqual([
        './missing',
      ])
    }
    expect([...(graph.staticImporters.get(shared) ?? [])]).toEqual([
      join(project.root, 'a.ts'),
      join(project.root, 'b.ts'),
    ])
  })
})
