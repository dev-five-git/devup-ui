import { DevupUI } from '@devup-ui/rollup-plugin'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.tsx'],
  format: ['esm', 'cjs'],
  platform: 'neutral',
  dts: false,
  // Library mode: the components ship uncompiled and every application that
  // renders them compiles them, so the application lists this package in its
  // plugin's `include` option
  plugins: [DevupUI({ extractCss: false })],
})
