import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, expect, it } from 'bun:test'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(realpathSync(tmpdir()), 'devup-default-theme-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

const put = (file: string, config: object) =>
  writeFileSync(join(root, file), JSON.stringify(config))

// The engine keeps a theme for as long as its process runs, so only the first
// config of a process tells whether the plugin registered it in time
const themes = (command: string) => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dir, 'default-theme-config.ts'), root, command],
    { encoding: 'utf8' },
  )
  expect(result.stderr).toBe('')
  return JSON.parse(result.stdout) as (string | null)[]
}

it.each(['build', 'serve'])(
  'defines the first theme of the project as the default one (%s)',
  (command) => {
    put('devup.json', {
      theme: { colors: { light: { text: '#000' }, dark: { text: '#fff' } } },
    })
    expect(themes(command)).toEqual(['"light"'])
  },
)

it('defines the default theme of a config that is extended', () => {
  put('base.json', { theme: { colors: { dim: { text: '#999' } } } })
  put('devup.json', { extends: ['./base.json'] })
  expect(themes('build')).toEqual(['"dim"'])
})

it('defines no default theme without a color', () => {
  put('devup.json', {})
  expect(themes('build')).toEqual([null])
})
