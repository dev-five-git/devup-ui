import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'

import {
  collectNumberedFiles,
  extractedNeedles,
  seedFileNumbers,
} from '../numbering'

describe('collectNumberedFiles', () => {
  let root: string

  const write = (path: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), 'export {}')
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'devup-ui-numbering-'))
    write('src/b.tsx')
    write('src/a.tsx')
    write('src/nested/c.ts')
    write('src/readme.md')
    write('src/.cache/skipped.tsx')
    write('node_modules/@acme/ui/Button.tsx')
    write('node_modules/@acme/ui/node_modules/dep/skipped.tsx')
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('lists the project source and the included packages in path order', () => {
    const files = collectNumberedFiles({
      roots: [join(root, 'src'), join(root, 'missing')],
      include: ['@acme/ui', 'not-installed'],
      cwd: root,
    })
    expect(
      files.map((file) => file.slice(file.indexOf('devup-ui-numbering-'))),
    ).toEqual(
      [...files]
        .sort()
        .map((file) => file.slice(file.indexOf('devup-ui-numbering-'))),
    )
    expect(files.filter((file) => file.includes('/src/'))).toHaveLength(3)
    expect(files.some((file) => file.endsWith('/@acme/ui/Button.tsx'))).toBe(
      true,
    )
    expect(files.some((file) => file.includes('skipped'))).toBe(false)
  })

  it('numbers only the files that mention what the build extracts', () => {
    writeFileSync(join(root, 'src/a.tsx'), "import '@devup-ui/react'")
    const files = collectNumberedFiles({
      roots: [join(root, 'src')],
      cwd: root,
      needles: extractedNeedles('@devup-ui/react', {
        '@emotion/styled': 'styled',
      }),
      toId: (path) => path.slice(root.length).replaceAll('\\', '/'),
    })
    expect(files).toEqual(['/src/a.tsx'])
    expect(extractedNeedles('p', { a: 1, b: 2 })).toEqual([
      'p',
      '@stylexjs/stylex',
      'a',
      'b',
    ])
  })

  it('reports project MDX alongside sources, excluding included packages and hidden directories', () => {
    write('src/nested/b.test.mdx')
    write('src/a.MDX')
    write('src/.cache/old.mdx')
    write('src/node_modules/dep/page.mdx')
    write('node_modules/@acme/ui/readme.mdx')
    write('app/page.mdx')
    const options = {
      roots: [join(root, 'src'), join(root, 'app')],
      cwd: root,
      include: ['@acme/ui'],
    }
    const onProjectMdxFiles = mock()
    expect(collectNumberedFiles({ ...options, onProjectMdxFiles })).toEqual(
      collectNumberedFiles(options),
    )
    expect(onProjectMdxFiles).toHaveBeenCalledWith([
      join(root, 'src/a.MDX'),
      join(root, 'src/nested/b.test.mdx'),
      join(root, 'app/page.mdx'),
    ])
  })

  it('reports an empty scan and sees new MDX files on the next scan', () => {
    const onProjectMdxFiles = mock()
    const options = { roots: [join(root, 'src')], onProjectMdxFiles }
    collectNumberedFiles(options)
    expect(onProjectMdxFiles).toHaveBeenCalledWith([])
    write('src/new.mdx')
    collectNumberedFiles(options)
    expect(onProjectMdxFiles).toHaveBeenCalledWith([join(root, 'src/new.mdx')])
  })
  it('does not depend on the order of the roots', () => {
    const first = collectNumberedFiles({
      roots: [join(root, 'src'), join(root, 'node_modules/@acme/ui')],
      cwd: root,
    })
    const second = collectNumberedFiles({
      roots: [join(root, 'node_modules/@acme/ui'), join(root, 'src')],
      cwd: root,
    })
    expect(first).toEqual(second)
  })

  it('names files the way the plugin extracts them', () => {
    const files = collectNumberedFiles({
      roots: [join(root, 'src')],
      cwd: root,
      toId: (path) => `id:${path.slice(root.length).replaceAll('\\', '/')}`,
    })
    expect(files).toEqual([
      'id:/src/a.tsx',
      'id:/src/b.tsx',
      'id:/src/nested/c.ts',
    ])
  })
})

describe('seedFileNumbers', () => {
  it('seeds files, and nothing when there are none', () => {
    const seedFileMap = mock()
    seedFileNumbers({ seedFileMap }, [])
    expect(seedFileMap).not.toHaveBeenCalled()
    seedFileNumbers({ seedFileMap }, ['a'])
    expect(seedFileMap).toHaveBeenCalledWith(['a'])
  })
})
