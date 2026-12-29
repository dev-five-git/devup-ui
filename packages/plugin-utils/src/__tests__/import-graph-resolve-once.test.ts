import * as fs from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it, spyOn } from 'bun:test'

import { buildStaticImportGraph, createModuleResolver } from '../import-graph'
import { fixture } from './reservation-fixture'

describe('createModuleResolver', () => {
  it('probes fallback aliases only after the preferred source disappears', () => {
    using project = fixture()
    project.write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: { paths: { '@/*': ['src/*', 'fallback/*'] } },
      }),
    )
    project.write('src/theme.css.ts', 'preferred')
    project.write('fallback/theme.css.ts', 'fallback')
    const resolveModule = createModuleResolver({ cwd: project.root })
    const read = () => resolveModule('@/theme.css', 'src/app.tsx')?.code
    using stat = spyOn(fs, 'statSync')
    expect(read()).toBe('preferred')
    const fallback = join(project.root, 'fallback/theme.css.ts')
    expect(stat.mock.calls.some(([path]) => path === fallback)).toBe(false)

    fs.rmSync(join(project.root, 'src/theme.css.ts'))
    expect(read()).toBe('fallback')
    project.write('src/theme.css.ts', 'restored')
    expect(read()).toBe('restored')
  })

  it('uses native resolution only for the private manifest stamp path', () => {
    using project = fixture()
    project.write('node_modules/pkg/package.json', '{"main":"entry.js"}')
    project.write('node_modules/pkg/entry.js', 'entry')
    const manifest = join(project.root, 'node_modules/pkg/package.json')
    const entry = join(project.root, 'node_modules/pkg/entry.js')
    const expected = { path: fs.realpathSync(entry), code: 'entry' }
    const expectedManifest = fs.realpathSync(manifest)
    using native = spyOn(fs.realpathSync, 'native')
    const read = createModuleResolver({ cwd: project.root })
    expect(read('pkg', 'src/view.tsx')).toEqual(expected)
    expect(native).toHaveBeenCalledWith(manifest)
    expect(native).not.toHaveBeenCalledWith(entry)
    native.mockClear()

    const manifests: string[] = []
    const track = createModuleResolver({
      cwd: project.root,
      onPackageManifest: (path) => manifests.push(path),
    })
    expect(track('pkg', 'src/view.tsx')).toEqual(expected)
    expect(track('pkg', 'src/other.tsx')).toEqual(expected)
    expect(manifests).toEqual([expectedManifest, expectedManifest])
    expect(native).not.toHaveBeenCalled()

    native.mockImplementation(() => {
      throw new Error('native resolution unavailable')
    })
    expect(read('pkg', 'lib/other.tsx')).toEqual(expected)
    expect(native).toHaveBeenCalledWith(manifest)
  })
})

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
