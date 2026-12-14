import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

describe('two webpack watches over one engine', () => {
  for (const cssMode of ['single', 'per-file', 'atom'])
    for (const seed of [1, 2])
      it(`serve the stylesheets the engine holds after every edit (${cssMode}, seed ${seed})`, () => {
        // Given: a seeded sequence of edits; the harness fails on a watch
        // that serves a stale stylesheet once an edit settles, or never settles
        const fixture = mkdtempSync(join(tmpdir(), 'devup-cross-watch-'))
        try {
          const child = Bun.spawnSync(
            [
              'node',
              join(import.meta.dir, 'cross-compiler-watch.cjs'),
              fixture,
              cssMode,
              `${seed}`,
              '8',
            ],
            { stdout: 'pipe', stderr: 'pipe', timeout: 170000 },
          )
          // Then: every edit settled with every stylesheet current
          expect(child.exitCode, child.stderr.toString()).toBe(0)
          const { steps } = JSON.parse(child.stdout.toString()) as {
            steps: { compiles: number }[]
          }
          expect(steps).toHaveLength(8)
        } finally {
          rmSync(fixture, { recursive: true, force: true })
        }
      }, 180000)
})
