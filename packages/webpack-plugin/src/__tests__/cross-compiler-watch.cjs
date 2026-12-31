// Two webpack watches over one engine, as Next's server and client compilers:
// each builds an entry of its own, and both import a shared module and the
// stylesheets. A seeded sequence of edits (one file, two at once, a file
// added, deleted or reverted, edits in quick succession) runs; after each one
// settles, every stylesheet each watch served last must be the one the engine
// holds, though a watch's watcher never sees a file only the other builds
// change. With `fresh`, the sources compile once, as a start would.
//
//   node cross-compiler-watch.cjs <fixture> <single|per-file|atom> <seed> <steps>
//   node cross-compiler-watch.cjs <fixture> <single|per-file|atom> fresh
const assert = require('node:assert/strict')
const { mkdirSync, rmSync, writeFileSync } = require('node:fs')
const { join, relative } = require('node:path')
const {
  webpack,
} = require('../../../next-plugin/node_modules/next/dist/compiled/webpack/webpack')
const { getFileNumByFilename, loadCompiler } = require('@devup-ui/plugin-utils')
const { DevupUIWebpackPlugin } = require('../../dist/index.cjs')

const [fixture, cssMode, seedArg, stepsArg] = process.argv.slice(2)
assert(fixture && ['single', 'per-file', 'atom'].includes(cssMode))
const fresh = seedArg === 'fresh'
const wasm = loadCompiler('wasm')
mkdirSync(join(fixture, 'src'), { recursive: true })
process.chdir(fixture)

console.info = (...args) => console.error(...args)

/** A small seeded random source (mulberry32), so a failing sequence replays */
let state = Number(seedArg) >>> 0
const random = (n) => {
  state = (state + 0x6d2b79f5) >>> 0
  let t = state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n)
}
const COLORS = ['red', 'blue', 'teal', 'olive', 'navy', 'maroon', '#123']

/** The sources, by name; `null` once deleted */
const files = {}
const source = (color, imports = []) =>
  `import { css } from '@devup-ui/react'\n${imports.map((name) => `import './${name}'\n`).join('')}export const style = css({ color: '${color}', padding: ${color.length} })\n`
const put = (name, content) => {
  files[name] = content
  if (content === null) rmSync(join(fixture, 'src', name), { force: true })
  else writeFileSync(join(fixture, 'src', name), content)
}
if (!fresh) {
  put('a.js', source('red', ['shared.js']))
  put('b.js', source('blue', ['shared.js']))
  put('shared.js', source('green'))
  writeFileSync(join(fixture, 'devup.json'), '{}')
}

const config = (name) => ({
  name,
  mode: 'development',
  context: fixture,
  cache: { type: 'memory' },
  devtool: false,
  // Atom hoisting shares the atoms of two routes or more
  entry:
    cssMode === 'atom'
      ? { main: `./src/${name}.js`, shared: './src/shared.js' }
      : { main: `./src/${name}.js` },
  output: { path: join(fixture, 'out', name), filename: '[name].js' },
  experiments: { css: true },
  module: { rules: [{ test: /\.css$/, type: 'css' }] },
  plugins: [
    new DevupUIWebpackPlugin({
      engine: 'wasm',
      watch: true,
      singleCss: cssMode === 'single',
      atomHoist: cssMode === 'atom' ? 2 : 0,
    }),
  ],
})
const compiler = webpack([config('a'), config('b')])
const served = {}
const errors = {}
let compiles = 0
let lastDone = Date.now()
let running = 0
for (const child of compiler.compilers) {
  child.hooks.watchRun.tap('test', () => {
    running += 1
  })
  child.hooks.done.tap('test', (stats) => {
    running -= 1
    compiles += 1
    lastDone = Date.now()
    // A file can be read while it is being written. The watch then compiles it
    // again, so only the errors it settles with count
    errors[child.name] = stats.hasErrors() ? stats.toString('errors-only') : ''
    served[child.name] = Object.fromEntries(
      [...(globalThis.__devupUiServedCss.get(stats.compilation) ?? [])].map(
        ([path, css]) => [relative(fixture, path).replaceAll('\\', '/'), css],
      ),
    )
  })
}
/** Once no watch has compiled for a while; a watch that never settles fails */
const quiet = () =>
  new Promise((resolve, reject) => {
    const until = Date.now() + 30000
    const check = () => {
      if (running === 0 && Date.now() - lastDone > 1200) resolve()
      else if (Date.now() > until) reject(new Error('the watches never settle'))
      else setTimeout(check, 50)
    }
    setTimeout(check, 50)
  })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Every stylesheet each watch served last is the one the engine holds */
function assertCurrent(step) {
  for (const name of ['a', 'b']) {
    assert(!errors[name], `${step}: ${name} has errors\n${errors[name]}`)
    assert(Object.keys(served[name]).length > 0, `${name} serves nothing`)
    for (const [path, css] of Object.entries(served[name]))
      assert.equal(
        css,
        wasm.getCss(getFileNumByFilename(join(fixture, path)), true),
        `${step}: ${name} serves ${path} stale`,
      )
  }
}

/** One edit a developer makes */
async function edit(step) {
  const color = () => COLORS[random(COLORS.length)]
  const entry = ['a.js', 'b.js', 'shared.js'][random(3)]
  const importsOf = (name) =>
    [...(files[name].matchAll(/import '\.\/([\w.]+)'/g) ?? [])].map(
      ([, file]) => file,
    )
  const kinds = ['one', 'one', 'two', 'add', 'delete', 'revert', 'rapid']
  const kind = kinds[random(kinds.length)]
  switch (kind) {
    case 'one':
      put(entry, source(color(), importsOf(entry)))
      break
    case 'two':
      put('a.js', source(color(), importsOf('a.js')))
      put('b.js', source(color(), importsOf('b.js')))
      break
    case 'add': {
      const name = `extra${step}.js`
      put(name, source(color()))
      put(entry, source(color(), [...importsOf(entry), name]))
      break
    }
    case 'delete': {
      const extra = importsOf(entry).find((name) => name !== 'shared.js')
      if (!extra) return edit(step)
      put(
        entry,
        source(
          color(),
          importsOf(entry).filter((name) => name !== extra),
        ),
      )
      if (!Object.values(files).some((content) => content?.includes(extra)))
        put(extra, null)
      break
    }
    case 'revert': {
      const before = files[entry]
      put(entry, source(color(), importsOf(entry)))
      await sleep(random(2) ? 5 : 300)
      put(entry, before)
      break
    }
    case 'rapid':
      for (let index = 0; index < 3; index++) {
        put(entry, source(color(), importsOf(entry)))
        await sleep(random(60))
      }
      break
  }
  return kind
}

async function run() {
  const watching = compiler.watch({ aggregateTimeout: 20 }, (error) => {
    if (error) throw error
  })
  const steps = []
  const close = (target) =>
    new Promise((resolve, reject) =>
      target.close((error) => (error ? reject(error) : resolve())),
    )
  try {
    await quiet()
    assertCurrent('start')
    if (!fresh)
      for (let step = 0; step < Number(stepsArg); step++) {
        const before = compiles
        const kind = await edit(step)
        await quiet()
        assertCurrent(`step ${step} (${kind})`)
        steps.push({
          kind,
          compiles: compiles - before,
          served: structuredClone(served),
        })
      }
  } finally {
    // Run shutdown hooks and let Node drain pending Windows watcher callbacks.
    await close(watching)
    await close(compiler)
  }
  process.stdout.write(JSON.stringify({ steps, served, files }))
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
