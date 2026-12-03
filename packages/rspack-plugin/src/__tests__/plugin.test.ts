import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { DevupUIWebpackPlugin } from '@devup-ui/webpack-plugin'
import { type Compiler, rspack, type Stats } from '@rspack/core'
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'

import { DevupUIRspackPlugin } from '../index'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'devup-rspack-build-'))
  write({
    'devup.json': JSON.stringify({
      theme: { colors: { default: { primary: '#17395b' } } },
    }),
    'src/main.tsx': `import { Box, globalCss } from '@devup-ui/react'
import { badge } from './styles'
globalCss({ body: { margin: 0 } })
const App = () => <Box bg="$primary" p={4} className={badge} />
Object.assign(globalThis, { App, lazy: () => import('./Lazy') })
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

function createCompiler(
  plugin: DevupUIRspackPlugin,
  mode: 'development' | 'production' = 'production',
): Compiler {
  return rspack({
    mode,
    context: root,
    entry: './src/main.tsx',
    output: { path: join(root, 'dist'), clean: true },
    externals: {
      react: 'React',
      'react/jsx-runtime': 'ReactJsx',
      'react/jsx-dev-runtime': 'ReactJsxDev',
      '@devup-ui/react': 'DevupUI',
    },
    externalsType: 'var',
    resolve: { extensions: ['.tsx', '.ts', '.js'] },
    optimization: { minimize: false },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          loader: 'builtin:swc-loader',
          options: {
            jsc: {
              parser: { syntax: 'typescript', tsx: true },
              transform: { react: { runtime: 'automatic' } },
            },
          },
          type: 'javascript/auto',
        },
        { test: /\.css$/, type: 'css/auto' },
      ],
    },
    plugins: [plugin],
  })
}

function close(compiler: Compiler) {
  return new Promise<void>((resolve, reject) =>
    compiler.close((error) => (error ? reject(error) : resolve())),
  )
}

async function build(plugin: DevupUIRspackPlugin) {
  const compiler = createCompiler(plugin)
  const stats = await new Promise<Stats | undefined>((resolve, reject) =>
    compiler.run((error, result) => (error ? reject(error) : resolve(result))),
  )
  await close(compiler)
  expect(stats?.toJson({ all: false, errors: true }).errors).toEqual([])
  return stylesheets()
}

/** The emitted stylesheets by file name */
function stylesheets() {
  return Object.fromEntries(
    readdirSync(join(root, 'dist'))
      .filter((name) => name.endsWith('.css'))
      .map((name) => [name, readFileSync(join(root, 'dist', name), 'utf-8')]),
  )
}

/** What a compilation failed with, thrown or reported in its stats */
function compilationErrors(error: Error | null, stats: Stats | undefined) {
  if (error) return [error.message]
  return (stats?.toJson({ all: false, errors: true }).errors ?? []).map(
    ({ message }) => message,
  )
}

describe('DevupUIRspackPlugin', () => {
  it('applies the Webpack plugin to the Rspack compiler', () => {
    const apply = spyOn(DevupUIWebpackPlugin.prototype, 'apply')
    apply.mockImplementation(() => {})
    try {
      const plugin = new DevupUIRspackPlugin({ singleCss: true })
      const compiler = createCompiler(plugin)
      expect(apply).toHaveBeenCalledTimes(1)
      expect(apply.mock.calls[0]?.[0]).toBe(compiler)
    } finally {
      apply.mockRestore()
    }
  })

  it('emits the styles of every chunk with its own stylesheet', async () => {
    const sheets = await build(new DevupUIRspackPlugin())
    const all = Object.values(sheets).join('\n').toLowerCase()
    expect(all).toContain('--primary:#17395b')
    expect(all).toContain('margin:0')
    expect(all).toContain('color:#13579b')
    const main = sheets['main.css'] ?? ''
    const lazy = Object.entries(sheets).find(([name]) => name !== 'main.css')
    expect(lazy?.[1].toLowerCase()).toContain('background:#abcdef')
    expect(main.toLowerCase()).not.toContain('#abcdef')
    expect(readFileSync(join(root, 'df/theme.d.ts'), 'utf-8')).toContain(
      'primary',
    )
  })

  it('emits every style in one stylesheet with singleCss', async () => {
    const sheets = await build(new DevupUIRspackPlugin({ singleCss: true }))
    const all = Object.values(sheets).join('\n').toLowerCase()
    expect(all).toContain('color:#13579b')
    expect(all).toContain('background:#abcdef')
    expect(all).toContain(':hover')
  })

  it('stops compiling in watch mode once nothing changes', async () => {
    const compiler = createCompiler(
      new DevupUIRspackPlugin({ watch: true }),
      'development',
    )
    let builds = 0
    const errors: string[] = []
    const watching = compiler.watch(
      { aggregateTimeout: 50 },
      (error, stats) => {
        errors.push(...compilationErrors(error, stats))
        builds += 1
      },
    )
    // The files the first compilation writes start at most two more
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const settled = builds
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await new Promise<void>((resolve) => watching.close(() => resolve()))
    await close(compiler)
    expect(settled).toBeGreaterThan(0)
    expect(settled).toBeLessThanOrEqual(3)
    expect(builds).toBe(settled)
    expect(errors).toEqual([])
  }, 30000)

  it('compiles again in watch mode', async () => {
    const compiler = createCompiler(new DevupUIRspackPlugin({ watch: true }))
    let builds = 0
    let edited: () => void = () => {}
    const rebuilt = new Promise<void>((resolve, reject) => {
      edited = resolve
      const watching = compiler.watch(
        { aggregateTimeout: 50 },
        (error, stats) => {
          const errors = compilationErrors(error, stats)
          if (errors.length) return reject(new Error(errors.join('\n')))
          builds += 1
          if (builds === 1)
            // Same-length edit so the timestamp is the only other change
            setTimeout(
              () =>
                write({
                  'src/styles.ts': `import { css } from '@devup-ui/react'
export const badge = css({ color: '#24680a' })
`,
                }),
              200,
            )
          else if (
            Object.values(stylesheets())
              .join('\n')
              .toLowerCase()
              .includes('#24680a')
          )
            watching.close(() => resolve())
        },
      )
    })
    await Promise.race([
      rebuilt,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('no rebuild')), 20000),
      ),
    ])
    edited()
    await close(compiler)
    expect(builds).toBeGreaterThan(1)
  }, 30000)
})
