import { DevupUI } from '@devup-ui/rollup-plugin'
import { defineConfig } from 'rolldown'

import { htmlPage } from './html-page.mjs'

export default defineConfig({
  input: 'src/main.jsx',
  platform: 'browser',
  output: { dir: 'dist', format: 'es' },
  transform: {
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  },
  plugins: [
    DevupUI({ singleCss: process.env.RELEASE_SINGLE_CSS === '1' }),
    htmlPage(),
  ],
})
