import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import ts from '@typescript/typescript6'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { rolldown } from 'rolldown'
import { type Plugin as RollupPlugin, rollup, watch } from 'rollup'

import { DevupUI } from '../plugin'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rollup-build-'))
  write({
    'devup.json': JSON.stringify({
      theme: { colors: { default: { primary: '#17395b' } } },
    }),
    'src/main.tsx': `import { Box, globalCss } from '@devup-ui/react'
import { badge } from './styles'
globalCss({ body: { margin: 0 } })
export const App = () => <Box bg="$primary" p={4} className={badge} />
export const lazy = () => import('./Lazy')
`,
    'src/styles.ts': `import { css } from '@devup-ui/react'
export const badge = css({ color: '#13579b' })
`,
    'src/Lazy.tsx': `import { Box } from '@devup-ui/react'
export default () => <Box bg="#abcdef" _hover={{ bg: '#123456' }} />
`,
  })
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function write(files: Record<string, string>) {
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
  }
}

const external = (id: string) =>
  id === '@devup-ui/react' || id === 'react' || id.startsWith('react/')

/**
 * What Rollup needs besides Devup UI to read the fixture: extensionless
 * relative imports and TSX, which Rolldown handles on its own
 */
const rollupSources: RollupPlugin = {
  name: 'sources',
  resolveId(source, importer) {
    if (!importer || !source.startsWith('.')) return null
    for (const extension of ['.tsx', '.ts']) {
      const path = resolve(dirname(importer), `${source}${extension}`)
      if (existsSync(path)) return path
    }
    return null
  },
  transform(code, id) {
    if (!/\.tsx?$/.test(id)) return null
    return ts.transpileModule(code, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
      },
      fileName: id,
    }).outputText
  },
}

type Output = readonly {
  readonly type: string
  readonly fileName: string
  readonly name?: string
  readonly names?: readonly string[]
  readonly code?: string
  readonly source?: string | Uint8Array
}[]

function sheets(output: Output) {
  return Object.fromEntries(
    output
      .filter((file) => file.type === 'asset')
      .map((file) => [file.names?.[0] ?? file.name, String(file.source)]),
  )
}

function code(output: Output) {
  return output
    .filter((file) => file.type === 'chunk')
    .map((file) => file.code)
    .join('\n')
}

describe.each(['rollup', 'rolldown'] as const)('%s', (bundler) => {
  async function build(singleCss: boolean): Promise<Output> {
    const plugins = [
      DevupUI({ root, singleCss }),
      ...(bundler === 'rollup' ? [rollupSources] : []),
    ]
    const input = join(root, 'src/main.tsx')
    if (bundler === 'rollup') {
      const bundle = await rollup({ input, external, plugins })
      try {
        return (await bundle.generate({ format: 'es' })).output
      } finally {
        await bundle.close()
      }
    }
    const bundle = await rolldown({ input, external, plugins, cwd: root })
    try {
      return (await bundle.generate({ format: 'es' })).output
    } finally {
      await bundle.close()
    }
  }

  it('emits the shared stylesheet and one for each chunk', async () => {
    const output = await build(false)
    const css = sheets(output)
    expect(Object.keys(css).sort()).toEqual([
      'Lazy.css',
      'devup-ui.css',
      'main.css',
    ])
    expect(css['devup-ui.css']).toContain('--primary:#17395B')
    expect(css['devup-ui.css']).toContain('body{margin:0}')
    expect(css['main.css']).toContain('background:var(--primary)')
    expect(css['main.css']).toContain('color:#13579B')
    expect(css['Lazy.css']).toContain(':hover{background:#123456}')
    expect(css['Lazy.css']).not.toContain('--primary')
    expect(code(output)).not.toContain('@devup-ui/react')
    expect(code(output)).not.toContain('devup-ui-sheet')
    expect(existsSync(join(root, 'df/theme.d.ts'))).toBe(true)
  })

  it('emits every style in one stylesheet in singleCss mode', async () => {
    const output = await build(true)
    const css = sheets(output)
    expect(Object.keys(css)).toEqual(['devup-ui.css'])
    for (const style of [
      '--primary:#17395B',
      'background:var(--primary)',
      'color:#13579B',
      ':hover{background:#123456}',
    ])
      expect(css['devup-ui.css']).toContain(style)
  })

  it('names the same classes whatever the build order', async () => {
    const first = code(await build(false))
    const second = code(await build(false))
    expect(second).toBe(first)
  })
})

describe('rollup watch mode', () => {
  it('rebuilds the stylesheets when a module or the theme changes', async () => {
    const outDir = join(root, 'dist')
    const watcher = watch({
      input: join(root, 'src/main.tsx'),
      external,
      plugins: [DevupUI({ root, singleCss: true }), rollupSources],
      output: { dir: outDir, assetFileNames: '[name][extname]' },
      watch: { buildDelay: 50 },
    })
    const sheet = () => readFileSync(join(outDir, 'devup-ui.css'), 'utf-8')
    const built = () =>
      new Promise<void>((done, fail) => {
        const listener = (event: { code: string; error?: unknown }) => {
          if (event.code === 'END') {
            watcher.off('event', listener)
            done()
          }
          if (event.code === 'ERROR') {
            watcher.off('event', listener)
            fail(event.error)
          }
        }
        watcher.on('event', listener)
      })
    // Rollup starts to watch a file without telling when it does, and misses
    // what is written right after a build: write it again until it is seen
    const rebuilt = async (files: Record<string, string>) => {
      const build = built()
      const again = setInterval(() => write(files), 500)
      const seen = () => clearInterval(again)
      watcher.on('change', seen)
      write(files)
      try {
        await build
      } finally {
        seen()
        watcher.off('change', seen)
      }
    }
    try {
      await built()
      expect(sheet()).toContain('--primary:#17395B')
      expect(sheet()).toContain('color:#13579B')

      await rebuilt({
        'src/styles.ts': `import { css } from '@devup-ui/react'
export const badge = css({ color: '#2468ac' })
`,
      })
      expect(sheet()).toContain('color:#2468AC')

      await rebuilt({
        'devup.json': JSON.stringify({
          theme: { colors: { default: { primary: '#5b3917' } } },
        }),
      })
      expect(sheet()).toContain('--primary:#5B3917')
      expect(sheet()).toContain('color:#2468AC')
    } finally {
      await watcher.close()
    }
  }, 30_000)
})
