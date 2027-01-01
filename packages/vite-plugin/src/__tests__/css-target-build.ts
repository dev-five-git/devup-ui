// Builds one page with the options given and prints the CSS it ships.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { build, type UserConfig } from 'vite'

import { DevupUI } from '../plugin'

const [root, options] = process.argv.slice(2) as [string, string]
mkdirSync(join(root, 'src'), { recursive: true })
writeFileSync(join(root, 'devup.json'), '{}')
writeFileSync(join(root, 'package.json'), '{"type":"module"}')
writeFileSync(
  join(root, 'index.html'),
  '<script type="module" src="/src/main.js"></script>',
)
writeFileSync(
  join(root, 'src/main.js'),
  `import { css } from '@devup-ui/react'
console.log(css({ maskSize: 'contain', color: 'light-dark(red, blue)' }))`,
)
process.chdir(root)
const config = JSON.parse(options) as UserConfig
await build({
  ...config,
  configFile: false,
  root,
  logLevel: 'silent',
  plugins: [
    DevupUI({
      engine: 'wasm',
      distDir: join(root, 'df'),
      devupFile: join(root, 'devup.json'),
    }),
  ],
})
const assets = join(root, 'dist/assets')
process.stdout.write(
  readdirSync(assets)
    .filter((file) => file.endsWith('.css'))
    .map((file) => readFileSync(join(assets, file), 'utf8'))
    .join(''),
)
