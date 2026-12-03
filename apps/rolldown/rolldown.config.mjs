import { DevupUI } from '@devup-ui/rollup-plugin'
import html from '@rollup/plugin-html'
import { defineConfig } from 'rolldown'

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
  platform: 'browser',
  output: { dir: 'dist', format: 'es' },
  transform: {
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  },
  plugins: [
    // Per-chunk stylesheets: `devup-ui.css` with the shared styles, one for
    // the main chunk and one for the lazy chunk. The library built with
    // tsdown ships uncompiled and is compiled here, with this app's theme.
    DevupUI({ include: ['tsdown-lib-example'] }),
    html({ title: 'Devup UI on Rolldown', template }),
  ],
})
