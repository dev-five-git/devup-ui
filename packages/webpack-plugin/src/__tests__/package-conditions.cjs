const assert = require('node:assert/strict')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { join } = require('node:path')
const {
  webpack,
} = require('../../../next-plugin/node_modules/next/dist/compiled/webpack/webpack')
const { DevupUIWebpackPlugin } = require('../../dist/index.cjs')

const [fixture, extension] = process.argv.slice(2)
process.chdir(fixture)
writeFileSync('package.json', '{"private":true}')
mkdirSync('src')
const entry = `./src/app.${extension}`
writeFileSync(
  entry,
  extension === 'cjs'
    ? `require('@devup-ui/reset-css').resetCss()
       module.exports = require('@devup-ui/components').Button`
    : `import { resetCss } from '@devup-ui/reset-css'
       import { Button } from '@devup-ui/components'
       resetCss()
       export default Button`,
)

async function run() {
  const compiler = webpack({
    mode: 'production',
    context: fixture,
    entry,
    experiments: { css: true },
    module: { rules: [{ test: /\.css$/, type: 'css' }] },
    optimization: { minimize: false },
    externalsType: 'commonjs',
    externals: [/^react(?:\/|$)/],
    output: {
      path: join(fixture, 'out'),
      filename: 'app.cjs',
      library: { type: 'commonjs2' },
      publicPath: '/',
    },
    plugins: [new DevupUIWebpackPlugin({ engine: 'wasm' })],
  })
  try {
    const stats = await new Promise((resolve, reject) =>
      compiler.run((error, result) =>
        error ? reject(error) : resolve(result),
      ),
    )
    assert(!stats.hasErrors(), stats.toString('errors-only'))
    const load = createRequire(join(fixture, entry))
    const { createElement } = load('react')
    const { renderToStaticMarkup } = load('react-dom/server')
    const button = load('../out/app.cjs')
    const html = renderToStaticMarkup(
      createElement(button.default ?? button, { disabled: true }, 'Save'),
    )
    const css = stats
      .toJson({ all: false, assets: true })
      .assets.filter(({ name }) => name.endsWith('.css'))
      .map(({ name }) => readFileSync(join('out', name), 'utf8'))
      .join('')
    assert.match(css, /background-repeat:no-repeat/)
    assert.match(css, /box-sizing:border-box/)
    assert.match(html, /<button\b[^>]* disabled[^>]*>.*Save/)
    const classes = html
      .match(/<button\b[^>]* class="([^"]+)"/)?.[1]
      .trim()
      .split(/\s+/)
    assert(
      classes?.some((name) => css.includes(`.${name}{`)),
      html,
    )
  } finally {
    await new Promise((resolve, reject) =>
      compiler.close((error) => (error ? reject(error) : resolve())),
    )
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
