import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { type SourceCache, withSourceCache } from '@devup-ui/plugin-utils'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
  collectCompiledMdxFiles,
  collectNumberedMdxFiles,
  listMdxFiles,
  mdxEsm,
} from '../mdx'

let root: string

function write(path: string, content = ''): string {
  const file = join(root, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
  return file
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-mdx-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('listMdxFiles', () => {
  it('lists MDX documents outside node_modules and dot directories', () => {
    const page = write('app/page.mdx')
    const upper = write('app/docs/Guide.MDX')
    write('app/page.tsx')
    write('node_modules/pkg/readme.mdx')
    write('.cache/old.mdx')
    expect(listMdxFiles(root)).toEqual([upper, page].sort())
  })

  it('lists nothing for a missing directory', () => {
    expect(listMdxFiles(join(root, 'missing'))).toEqual([])
  })
})

describe('mdxEsm', () => {
  it('keeps the import and export blocks MDX takes as module code', () => {
    expect(
      mdxEsm(
        [
          "import { Box } from '@devup-ui/react'",
          "import Snippet from './Snippet.mdx'",
          '',
          '# Title',
          '',
          'export const meta = {',
          "  title: 'Doc',",
          '}',
          '',
          'Text',
        ].join('\r\n'),
      ),
    ).toBe(
      [
        "import { Box } from '@devup-ui/react'",
        "import Snippet from './Snippet.mdx'",
        'export const meta = {',
        "  title: 'Doc',",
        '}',
      ].join('\n'),
    )
  })

  it('skips fenced code, indented lines and paragraph continuations', () => {
    expect(
      mdxEsm(
        [
          '```tsx',
          "import { Box } from '@devup-ui/react'",
          '```',
          "import { A } from './after-fence.mdx'",
          '',
          '~~~~',
          "import { B } from './tilde.mdx'",
          '~~~~',
          '',
          "    import { C } from './indented.mdx'",
          '',
          'A paragraph line',
          "import { D } from './continued.mdx'",
        ].join('\n'),
      ),
    ).toBe('')
  })
})

describe('collectCompiledMdxFiles', () => {
  it('takes MDX route files only when pageExtensions lists mdx', () => {
    write('src/app/page.mdx')
    write('src/app/docs/layout.mdx')
    write('src/app/docs/Card.mdx')
    write('src/pages/blog/post.mdx')
    const options = { cwd: root, srcDir: join(root, 'src'), compiledFiles: [] }
    expect(
      collectCompiledMdxFiles({
        ...options,
        pageExtensions: ['tsx', 'mdx'],
      }),
    ).toEqual([
      'src/app/docs/layout.mdx',
      'src/app/page.mdx',
      'src/pages/blog/post.mdx',
    ])
    expect(
      collectCompiledMdxFiles({ ...options, pageExtensions: ['tsx'] }),
    ).toEqual([])
    expect(
      collectCompiledMdxFiles({ ...options, pageExtensions: undefined }),
    ).toEqual([])
  })

  it('follows relative MDX imports from compiled sources and documents', () => {
    write(
      'src/app/page.tsx',
      [
        "import Intro from './Intro.mdx'",
        "import Missing from './Missing.mdx'",
        "import Aliased from '@/content/Aliased.mdx'",
        "import { Box } from '@devup-ui/react'",
      ].join('\n'),
    )
    write('src/app/plain.tsx', "import { Box } from '@devup-ui/react'")
    write(
      'src/app/Intro.mdx',
      ["import Part from '../content/Part.mdx'", '', '# Intro'].join('\n'),
    )
    write(
      'src/content/Part.mdx',
      ["import Intro from '../app/Intro.mdx'", '', 'Part'].join('\n'),
    )
    write('src/content/Aliased.mdx')
    expect(
      collectCompiledMdxFiles({
        cwd: root,
        srcDir: join(root, 'src'),
        pageExtensions: ['tsx'],
        compiledFiles: ['src/app/page.tsx', 'src/app/plain.tsx'],
      }),
    ).toEqual(['src/app/Intro.mdx', 'src/content/Part.mdx'])
  })

  // The prewarm and the file numbering read the same compiled files: inside
  // the build's source cache they are read from disk once
  it('reads the compiled files and documents through the source cache', () => {
    const page = write('src/app/page.tsx', "import Intro from './Intro.mdx'")
    const plain = write('src/app/plain.tsx', 'export const a = 1')
    const intro = write('src/app/Intro.mdx', '# Intro')
    const cache: SourceCache = new Map()
    expect(
      withSourceCache(
        () =>
          collectCompiledMdxFiles({
            cwd: root,
            srcDir: join(root, 'src'),
            pageExtensions: ['tsx'],
            compiledFiles: ['src/app/page.tsx', 'src/app/plain.tsx'],
          }),
        cache,
      ),
    ).toEqual(['src/app/Intro.mdx'])
    expect([...cache.keys()].sort()).toEqual([intro, page, plain].sort())
  })
})

describe('collectNumberedMdxFiles', () => {
  it('uses the same source scan for MDX, including an empty result', () => {
    const doc = write('src/a.MDX', '@devup-ui/react')
    const plain = write('src/b.mdx', '# No styles')
    write('src/later.mdx', '@devup-ui/react')
    const roots = [join(root, 'src')]
    const needles = ['@devup-ui/react']
    expect(collectNumberedMdxFiles(roots, root, needles, [])).toEqual([])
    expect(collectNumberedMdxFiles(roots, root, needles, [doc, plain])).toEqual(
      ['src/a.MDX'],
    )
  })

  it('numbers the documents that mention a needle anywhere', () => {
    write('src/a.mdx', "import { Box } from '@devup-ui/react'\n\n<Box />")
    write('src/b.mdx', "```tsx\nimport { Box } from '@devup-ui/react'\n```")
    write('src/c.mdx', '# Guide\n\nInstall `@devup-ui/react` first.')
    write('src/d.mdx', '# Plain\n\nNothing to extract.')
    write('app/e.mdx', "import { css } from 'custom-ui'")
    expect(
      collectNumberedMdxFiles([join(root, 'src'), join(root, 'app')], root, [
        '@devup-ui/react',
        'custom-ui',
      ]),
    ).toEqual(['src/a.mdx', 'src/b.mdx', 'src/c.mdx', 'app/e.mdx'])
  })

  // The compiled document keeps a code block's text as a string, and the
  // extractor numbers any module whose text mentions a needle: the seed must
  // number the document too, or it is numbered in compile order.
  it('numbers a document whose only mention is in a code block', () => {
    write(
      'src/app/docs/box/page.mdx',
      "export const metadata = { title: 'Box' }\n\n# Box\n\n```tsx\nimport { Box } from '@devup-ui/react'\n```\n",
    )
    expect(
      collectNumberedMdxFiles([join(root, 'src')], root, ['@devup-ui/react']),
    ).toEqual(['src/app/docs/box/page.mdx'])
  })

  it('reads the documents through the source cache', () => {
    const doc = write('src/a.mdx', "import { Box } from '@devup-ui/react'")
    const cache: SourceCache = new Map()
    expect(
      withSourceCache(
        () =>
          collectNumberedMdxFiles([join(root, 'src')], root, [
            '@devup-ui/react',
          ]),
        cache,
      ),
    ).toEqual(['src/a.mdx'])
    expect([...cache.keys()]).toEqual([doc])
  })
})
