import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { it } from 'bun:test'

it.each(['cjs', 'mjs'])(
  'extracts reset-css and renders a styled Button from a production .%s entry',
  (extension) => {
    const fixture = mkdtempSync(join(tmpdir(), 'devup-webpack-conditions-'))
    try {
      // The landing app installs both workspace packages and React. Let
      // Webpack select their actual exports without aliases or custom rules.
      const modules = join(
        import.meta.dir,
        '../../../../apps/landing/node_modules',
      )
      mkdirSync(join(fixture, 'node_modules/@devup-ui'), { recursive: true })
      for (const name of [
        '@devup-ui/components',
        '@devup-ui/reset-css',
        'react',
        'react-dom',
      ]) {
        symlinkSync(
          realpathSync(join(modules, name)),
          join(fixture, 'node_modules', name),
          'junction',
        )
      }
      const child = Bun.spawnSync(
        [
          'node',
          join(import.meta.dir, 'package-conditions.cjs'),
          fixture,
          extension,
        ],
        { stdout: 'pipe', stderr: 'pipe', timeout: 45000 },
      )
      assert.equal(
        child.exitCode,
        0,
        child.stdout.toString() + child.stderr.toString(),
      )
    } finally {
      rmSync(fixture, { recursive: true, force: true })
    }
  },
  60000,
)
