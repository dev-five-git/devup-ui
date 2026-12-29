import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import {
  buildStaticImportGraph,
  extractedNeedles,
  mergeImportAliases,
  type StaticImportGraph,
} from '@devup-ui/plugin-utils'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
  assertSkippedFilesUnchanged,
  collectUnchangedFiles,
  createUnchangedFilesRegex,
} from '../turbo-skip'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-turbo-skip-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function project(files: Record<string, string>): void {
  writeFileSync(
    join(root, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { baseUrl: '.', paths: { '@/*': ['./src/*'] } },
    }),
  )
  for (const [file, code] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), code)
  }
}

function unchanged(
  options: { aliases?: Record<string, string | false>; jsx?: string } = {},
): string[] {
  const importAliases = mergeImportAliases(options.aliases, options.jsx)
  return collectUnchangedFiles({
    cwd: root,
    graph: buildStaticImportGraph(
      join(root, 'src'),
      join(root, 'tsconfig.json'),
    ),
    needles: extractedNeedles('@devup-ui/react', importAliases),
    importAliases,
  })
}

const page = (from: string, name = 'Card') =>
  `import { ${name} } from '${from}'\nexport default function Page() { return <${name} /> }\n`

describe('collectUnchangedFiles', () => {
  it('skips pages reaching Devup UI only through components that use it', () => {
    project({
      'src/app/layout.tsx':
        "import './globals.css'\nimport type { ReactNode } from 'react'\nexport default function Layout({ children }: { children: ReactNode }) { return <html><body>{children}</body></html> }\n",
      'src/app/globals.css': 'body { margin: 0 }',
      'src/app/a/page.tsx': page('@/components'),
      'src/app/b/page.tsx': page('../../components/Card'),
      'src/components/index.ts': "export { Card } from './Card'\n",
      'src/components/Card.tsx':
        "import { Box } from '@devup-ui/react'\nexport function Card() { return <Box p={1} /> }\n",
      'src/components/Plain.tsx':
        "import Link from 'next/link'\nimport { readFileSync } from 'node:fs'\nimport { useState } from 'react'\nexport const Plain = () => <Link href=\"/\">{String(useState)}{String(readFileSync)}</Link>\n",
    })
    expect(unchanged()).toEqual([
      'src/app/a/page.tsx',
      'src/app/b/page.tsx',
      'src/app/layout.tsx',
      'src/components/Plain.tsx',
      'src/components/index.ts',
    ])
  })

  it('keeps the loader on whatever imports a module handing Devup UI on', () => {
    project({
      // A barrel chain: `export *` of a module re-exporting the package
      'src/ui/index.ts': "export * from './box'\n",
      'src/ui/box.ts': "export { Box } from '@devup-ui/react'\n",
      'src/app/a/page.tsx': page('@/ui', 'Box'),
      // An exported variable set to an imported binding, through a namespace
      'src/deep/a.ts': "export * as deep from './b'\n",
      'src/deep/b.ts':
        "import { Box as B } from '@devup-ui/react'\nexport const Box = B\n",
      'src/app/b/page.tsx': page('@/deep/a', 'deep'),
      // `export default` of a name, with a comment before it
      'src/default/box.ts':
        "import { Box } from '@devup-ui/react'\nexport default /* the box */ Box\n",
      'src/app/c/page.tsx': page('../../default/box', 'Box'),
      // Destructured, beside another, and CommonJS
      'src/shapes/destructured.ts':
        "import * as UI from '@devup-ui/react'\nexport const { Box } = UI\n",
      'src/shapes/listed.ts':
        "import { Box } from '@devup-ui/react'\nexport const a = 1, B = Box\n",
      'src/shapes/common.js':
        "const { Box } = require('@devup-ui/react')\nmodule.exports = { Box }\n",
      'src/app/d/page.tsx': page('../../shapes/destructured', 'Box'),
      'src/app/e/page.tsx': page('../../shapes/listed', 'B'),
      'src/app/f/page.tsx': page('../../shapes/common', 'Box'),
      // A cycle that hands it on as well
      'src/cycle/a.ts': "export * from './b'\n",
      'src/cycle/b.ts':
        "export * from './a'\nexport { Box } from '@devup-ui/react'\n",
      'src/app/g/page.tsx': page('../../cycle/a', 'Box'),
      // A dynamic import of one
      'src/app/h/page.tsx':
        "export default async function Page() { const { Box } = await import('../../ui/box'); return <Box /> }\n",
    })
    expect(unchanged()).toEqual([])
  })

  it('follows dynamic imports through re-export cycles and stops at consumers', () => {
    project({
      'src/app/page.tsx': page('../a', 'Box'),
      'src/a.ts': "export * from './b'\n",
      'src/b.ts': "export * from './c'\n",
      'src/c.ts':
        "export * from './b'\nimport clsx from 'clsx'\nexport const load = () => import('./ui')\n",
      'src/ui.ts': "export { Box } from '@devup-ui/react'\n",
      'src/consumer.ts': "export function load() { return import('./ui') }\n",
      'src/plain.ts': "import { load } from './consumer'\nload()\n",
      'src/x.ts': "export * from './y'\n",
      'src/y.ts': "export * from './x'\n",
    })
    expect(unchanged()).toEqual(['src/plain.ts', 'src/x.ts', 'src/y.ts'])
  })

  it('keeps the loader on files the extractor reads for their own text', () => {
    project({
      'src/css-prop.tsx':
        'export const A = () => <div css={{ color: "red" }} />\n',
      'src/pragma.tsx':
        '/** @jsxImportSource @emotion/react */\nexport const A = () => <div />\n',
      'src/with-component.tsx':
        "import { Card } from './plain'\nexport const A = Card.withComponent('a')\n",
      'src/plain.tsx': 'export function Card() { return <div /> }\n',
      'src/theme.css.ts': 'export const color = "red"\n',
      'src/stylex.ts':
        "import * as stylex from '@stylexjs/stylex'\nexport const s = stylex\n",
    })
    expect(unchanged()).toEqual(['src/plain.tsx'])
  })

  it('reads aliased packages as Devup UI, built-in and configured', () => {
    project({
      'src/styled.tsx':
        "import styled from 'styled-components'\nexport const A = styled.div`color: red;`\n",
      'src/aliased.tsx':
        "import { css } from '@acme/css'\nexport const a = css({ color: 'red' })\n",
      'src/barrel.ts': "export { default as styled } from '@emotion/styled'\n",
      'src/app/page.tsx': page('../barrel', 'styled'),
      'src/plain.ts': 'export const a = 1\n',
    })
    expect(unchanged({ aliases: { '@acme/css': true } })).toEqual([
      'src/plain.ts',
    ])
  })

  it('keeps the loader on every JSX file when the project builds JSX with Emotion', () => {
    project({
      'src/a.tsx': 'export const A = () => <div />\n',
      'src/b.jsx': 'export const B = () => <div />\n',
      'src/c.ts': 'export const c = 1\n',
    })
    expect(unchanged({ jsx: '@emotion/react' })).toEqual(['src/c.ts'])
    expect(unchanged()).toEqual(['src/a.tsx', 'src/b.jsx', 'src/c.ts'])
  })

  it('keeps the loader on files importing what the graph cannot read', () => {
    project({
      'src/package.ts': "import clsx from 'clsx'\nexport const a = clsx\n",
      'src/outside.ts':
        "import { a } from '../outside/a'\nexport const b = a\n",
      'src/missing.ts': "import { a } from './absent'\nexport const b = a\n",
      'src/asset.ts':
        "import logo from './logo.svg?url'\nimport data from './data.json'\nexport const a = [logo, data]\n",
      'src/data.json': '{}',
      'outside/a.ts': "export { Box as a } from '@devup-ui/react'\n",
    })
    expect(unchanged()).toEqual(['src/asset.ts'])
  })

  it('keeps the loader on a file it cannot read and on what imports it', () => {
    const [read, gone] = ['src/read.ts', 'src/gone.ts'].map((file) =>
      join(root, file),
    )
    project({ 'src/read.ts': "export * from './gone'\n" })
    const graph: StaticImportGraph = {
      files: [gone, read],
      fileSet: new Set([gone, read]),
      staticImports: new Map([
        [gone, new Set()],
        [read, new Set([gone])],
      ]),
      staticImporters: new Map([
        [gone, new Set([read])],
        [read, new Set()],
      ]),
      dynamicTargets: new Set(),
      dynamicImports: new Map(),
    }
    expect(
      collectUnchangedFiles({
        cwd: root,
        graph,
        needles: ['@devup-ui/react'],
        importAliases: {},
      }),
    ).toEqual([])
  })
})

describe('createUnchangedFilesRegex', () => {
  it.each([
    ['/home/u/app', 'src/app/page.tsx', true],
    ['/home/u/app', 'app/src/app/page.tsx', true],
    ['/home/u/app', 'u/app/src/app/page.tsx', true],
    ['/home/u/app', '/home/u/app/src/app/page.tsx', true],
    ['/home/u/app', 'src\\app\\page.tsx', true],
    ['/home/u/app', 'src/app/(shop)/page.tsx', true],
    ['C:\\work\\app', 'C:/work/app/src/app/page.tsx', true],
    ['C:\\work\\app', 'work\\app\\src\\app\\page.tsx', true],
    ['/home/u/app', 'packages/ui/src/app/page.tsx', false],
    ['/home/u/app', 'node_modules/x/src/app/page.tsx', false],
    ['/home/u/app', 'src/app/page.tsx.bak', false],
    ['/home/u/app', 'src/app/shop/page.tsx', false],
    ['/home/u/app', 'u/src/app/page.tsx', false],
  ])('from %s, matches %s: %p', (cwd, path, expected) => {
    expect(
      createUnchangedFilesRegex(cwd, [
        'src/app/page.tsx',
        'src/app/(shop)/page.tsx',
      ]).test(path),
    ).toBe(expected)
  })
})

describe('assertSkippedFilesUnchanged', () => {
  it('passes files extracting leaves as they are', () => {
    expect(() =>
      assertSkippedFilesUnchanged([
        { filename: 'src/a.tsx', source: 'a', code: 'a' },
      ]),
    ).not.toThrow()
  })

  it('names the one file extracting changes', () => {
    expect(() =>
      assertSkippedFilesUnchanged([
        { filename: 'src/a.tsx', source: 'a', code: 'a' },
        { filename: 'src/b.tsx', source: 'b', code: 'b2' },
      ]),
    ).toThrow(
      'src/b.tsx needs the Devup UI loader, but the build left it out of it: the import graph found no Devup UI in it, yet extracting it changes it. Nothing was emitted with missing styles. Set DEVUP_UI_TURBOPACK_SKIP=0 to run the loader on every file, and please report this at https://github.com/dev-five-git/devup-ui/issues.',
    )
  })

  it('names every file extracting changes', () => {
    expect(() =>
      assertSkippedFilesUnchanged([
        { filename: 'src/a.tsx', source: 'a', code: 'a2' },
        { filename: 'src/b.tsx', source: 'b', code: 'b2' },
      ]),
    ).toThrow(
      'src/a.tsx, src/b.tsx need the Devup UI loader, but the build left them out of it: the import graph found no Devup UI in them, yet extracting them changes them.',
    )
  })
})
