import * as fs from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it, spyOn } from 'bun:test'

import { buildStaticImportGraph, createModuleResolver } from '../import-graph'
import { fileStamp, readSource, withSourceCache } from '../source-cache'
import { fixture } from './reservation-fixture'

describe('createModuleResolver', () => {
  it('reuses only regular files already checked in this snapshot', () => {
    using project = fixture()
    project.write('src/Card.ts/nested.ts', '')
    project.write('src/Card.tsx', 'component')
    const dir = join(project.root, 'src/Card.ts')
    const file = join(project.root, 'src/Card.tsx')
    const resolveModule = createModuleResolver({ cwd: project.root })
    const read = () => resolveModule('./Card', 'src/App.tsx')?.code
    const cache = new Map()
    withSourceCache(
      () => {
        fileStamp(dir)
        readSource(file)
        using stat = spyOn(fs, 'statSync')
        expect(read()).toBe('component')
        expect(stat.mock.calls.some(([path]) => path === dir)).toBe(true)
        expect(stat.mock.calls.some(([path]) => path === file)).toBe(false)
      },
      cache,
      { snapshot: true },
    )

    // Reusing the source cache must not keep a former resolution alive.
    fs.unlinkSync(file)
    withSourceCache(() => expect(read()).toBeUndefined(), cache, {
      snapshot: true,
    })
  })

  it('shares successful project aliases only within one snapshot', () => {
    using project = fixture()
    project.write(
      'tsconfig.json',
      JSON.stringify({ compilerOptions: { paths: { '@/*': ['shared/*'] } } }),
    )
    project.write('shared/Card.tsx', 'shared')
    project.write('src/a/Card.ts', 'first')
    project.write('src/b/Card.ts', 'second')
    const resolveModule = createModuleResolver({ cwd: project.root })
    const read = (dir: string, name = '@/Card') =>
      resolveModule(name, `src/${dir}/App.tsx`)?.code
    const cache = new Map()
    withSourceCache(
      () => {
        using stat = spyOn(fs, 'statSync')
        expect(read('a')).toBe('shared')
        expect(read('b')).toBe('shared')
        const earlier = join(project.root, 'shared/Card.ts')
        expect(
          stat.mock.calls.filter(([path]) => path === earlier),
        ).toHaveLength(1)
        expect(read('a', './Card')).toBe('first')
        expect(read('b', './Card')).toBe('second')
        expect(read('a', '@/Later')).toBeUndefined()
        project.write('shared/Later.ts', 'added')
        expect(read('b', '@/Later')).toBe('added')
      },
      cache,
      { snapshot: true },
    )

    project.write('shared/Card.ts', 'preferred')
    withSourceCache(() => expect(read('a')).toBe('preferred'), cache, {
      snapshot: true,
    })
    withSourceCache(() => {
      expect(read('a')).toBe('preferred')
      fs.unlinkSync(join(project.root, 'shared/Card.ts'))
      expect(read('b')).toBe('shared')
    }, cache)
  })

  it('shares a resolved package across importers only within one snapshot', () => {
    using project = fixture()
    const pkg = 'node_modules/@scope/pkg'
    const manifest = join(project.root, pkg, 'package.json')
    project.write(`${pkg}/package.json`, '{"main":"index.js"}')
    const canonical = fs.realpathSync(manifest)
    project.write(`${pkg}/index.js`, 'shared')
    project.write(`${pkg}/extra.js`, 'subpath')
    project.write(`src/c/${pkg}/package.json`, '{"main":"index.js"}')
    project.write(`src/c/${pkg}/index.js`, 'nearer')
    const manifests: string[] = []
    const resolveModule = createModuleResolver({
      cwd: project.root,
      onPackageManifest: (path) => manifests.push(path),
    })
    const read = (dir: string, specifier = '@scope/pkg') =>
      resolveModule(specifier, `src/${dir}/App.tsx`)?.code
    using files = spyOn(fs, 'readFileSync')
    const reads = () =>
      files.mock.calls.filter(([path]) => path === manifest).length
    const cache = new Map()
    withSourceCache(
      () => {
        expect(read('a')).toBe('shared')
        expect(read('b')).toBe('shared')
        expect(reads()).toBe(1)
        expect(manifests).toEqual([canonical, canonical])
        expect(read('b', '@scope/pkg/extra')).toBe('subpath')
        expect(read('c')).toBe('nearer')
      },
      cache,
      { snapshot: true },
    )

    files.mockClear()
    withSourceCache(() => expect(read('d')).toBe('shared'), cache, {
      snapshot: true,
    })
    expect(reads()).toBe(1)
    withSourceCache(() => {
      expect(read('e')).toBe('shared')
      expect(read('f')).toBe('shared')
    }, cache)
    expect(reads()).toBe(3)
  })

  it('does not cache missing packages or entries in a snapshot', () => {
    using project = fixture()
    const resolveModule = createModuleResolver({ cwd: project.root })
    const read = () => resolveModule('pkg', 'src/App.tsx')?.code
    withSourceCache(
      () => {
        expect(read()).toBeUndefined()
        project.write('node_modules/pkg/package.json', '{"main":"index.js"}')
        expect(read()).toBeUndefined()
        project.write('node_modules/pkg/index.js', 'installed')
        expect(read()).toBe('installed')
      },
      new Map(),
      { snapshot: true },
    )
  })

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
  it('skips known misses and probes unlisted directories only once', () => {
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
    expect(looked('missing.ts')).toBe(0)
    expect(looked('missing/index.ts')).toBe(1)
    for (const name of ['a.ts', 'b.ts']) {
      const file = join(project.root, name)
      expect([...(graph.staticImports.get(file) ?? [])]).toEqual([shared])
      expect([...(graph.unresolvedImports?.get(file) ?? [])]).toEqual([
        './missing',
      ])
    }
    expect([...(graph.staticImporters.get(shared) ?? [])]).toEqual([
      join(project.root, 'a.ts'),
      join(project.root, 'b.ts'),
    ])
  })

  it('rechecks extension priority on each scan without probing absent peers', () => {
    using project = fixture()
    project.write('main.ts', "import './Button'\nimport './Box.js'")
    project.write('Button.tsx', '')
    project.write('Box.tsx', '')
    const main = join(project.root, 'main.ts')
    const imports = () =>
      buildStaticImportGraph(project.root).staticImports.get(main)
    using stat = spyOn(fs, 'statSync')
    expect(imports()).toEqual(
      new Set([
        join(project.root, 'Button.tsx'),
        join(project.root, 'Box.tsx'),
      ]),
    )
    for (const name of ['Button.ts', 'Box.js', 'Box.ts'])
      expect(
        stat.mock.calls.some(([file]) => file === join(project.root, name)),
      ).toBe(false)
    project.write('Button.ts', '')
    project.write('Box.js', '')
    expect(imports()).toEqual(
      new Set([join(project.root, 'Button.ts'), join(project.root, 'Box.js')]),
    )
  })

  it('keeps disk checks for ambiguous spellings and non-file entries', () => {
    using project = fixture()
    project.write(
      'main.ts',
      "import './ui/Card'\nimport './ui/Button'\nimport './docs/Title'",
    )
    project.write('ui/card.TS', '')
    project.write('ui/Card.tsx', '')
    project.write('ui/Button.ts/nested.ts', '')
    project.write('ui/Button.tsx', '')
    project.write('docs/日本語.ts', '')
    project.write('docs/Title.tsx', '')
    using stat = spyOn(fs, 'statSync')
    const graph = buildStaticImportGraph(project.root)
    const imports = graph.staticImports.get(join(project.root, 'main.ts'))
    for (const name of ['ui/Card.ts', 'ui/Button.ts', 'docs/Title.ts'])
      expect(
        stat.mock.calls.some(([file]) => file === join(project.root, name)),
      ).toBe(true)
    // On case-insensitive volumes card.TS shadows Card.tsx outside the graph.
    expect(imports?.has(join(project.root, 'ui/Card.tsx'))).toBe(
      !fs.existsSync(join(project.root, 'ui/Card.ts')),
    )
    expect(imports?.has(join(project.root, 'ui/Button.tsx'))).toBe(true)
    expect(imports?.has(join(project.root, 'docs/Title.tsx'))).toBe(true)
  })
})
