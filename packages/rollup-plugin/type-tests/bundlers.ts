// The plugin's own structural types must stay assignable to the plugin
// option types of every bundler it supports, without depending on either.
import type { RolldownOptions, RolldownPluginOption } from 'rolldown'
import type { InputPluginOption, RollupOptions } from 'rollup'

import { DevupUI } from '../dist/index'

export const rollupPlugins: InputPluginOption = DevupUI()
export const rolldownPlugins: RolldownPluginOption = DevupUI()

export const rollupConfig: RollupOptions = {
  input: 'src/index.tsx',
  plugins: [DevupUI({ singleCss: true })],
}

export const rolldownConfig: RolldownOptions = {
  input: 'src/index.tsx',
  plugins: [DevupUI({ extractCss: false })],
}
