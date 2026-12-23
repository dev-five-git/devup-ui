// Resolves the config of a project once in a process of its own, and prints the
// default theme each environment replaces `process.env.DEVUP_UI_DEFAULT_THEME` with.
import { resolveConfig } from 'vite'

import { DevupUI } from '../plugin'

const [root, command] = process.argv.slice(2) as [string, 'build' | 'serve']
const config = await resolveConfig(
  {
    configFile: false,
    root,
    logLevel: 'silent',
    plugins: [DevupUI({ engine: 'wasm' })],
  },
  command,
)
const themes = [config, ...Object.values(config.environments)].map(
  ({ define }) => define?.['process.env.DEVUP_UI_DEFAULT_THEME'],
)
console.info(JSON.stringify([...new Set(themes)]))
process.exit(0)
