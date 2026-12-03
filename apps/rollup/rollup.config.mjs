import { DevupUI } from '@devup-ui/rollup-plugin'
import commonjs from '@rollup/plugin-commonjs'
import html from '@rollup/plugin-html'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import replace from '@rollup/plugin-replace'
import swc from '@rollup/plugin-swc'
import { defineConfig } from 'rollup'

/** An HTML page linking every emitted stylesheet and the entry script */
function template({ files, title }) {
  const styles = (files.css ?? [])
    .map(({ fileName }) => `<link rel="stylesheet" href="./${fileName}" />`)
    .join('')
  const scripts = (files.js ?? [])
    .filter((chunk) => chunk.isEntry)
    .map(
      ({ fileName }) => `<script type="module" src="./${fileName}"></script>`,
    )
    .join('')
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>${title}</title>${styles}</head><body><div id="root"></div>${scripts}</body></html>`
}

export default defineConfig({
  input: 'src/main.tsx',
  output: { dir: 'dist', format: 'es' },
  plugins: [
    // One stylesheet: Rollup loads no CSS at runtime, so the styles of the
    // lazy chunk are linked up front with every other style
    DevupUI({ singleCss: true }),
    nodeResolve({
      browser: true,
      extensions: ['.mjs', '.js', '.jsx', '.ts', '.tsx', '.json'],
    }),
    commonjs(),
    replace({
      preventAssignment: true,
      values: { 'process.env.NODE_ENV': JSON.stringify('production') },
    }),
    swc({
      swc: {
        jsc: {
          parser: { syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
        },
      },
    }),
    html({ title: 'Devup UI on Rollup', template }),
  ],
})
