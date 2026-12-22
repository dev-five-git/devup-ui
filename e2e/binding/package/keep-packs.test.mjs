import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'

import { root } from './provenance.mjs'

/** Runs the guard of a rerun with a `gh` that answers as given and writes down what it is asked */
function guard(attempt, answer) {
  const directory = mkdtempSync(join(tmpdir(), 'keep-packs-'))
  try {
    writeFileSync(
      join(directory, 'gh'),
      `#!/usr/bin/env bash\necho "gh $*" >&2\n${answer}\n`,
    )
    chmodSync(join(directory, 'gh'), 0o755)
    return spawnSync(
      'bash',
      [join(root, '.github/scripts/keep-native-packs.sh')],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${directory}${delimiter}${process.env.PATH}`,
          GITHUB_REPOSITORY: 'owner/repo',
          GITHUB_RUN_ID: '42',
          GITHUB_RUN_ATTEMPT: attempt,
        },
      },
    )
  } finally {
    rmSync(directory, { recursive: true })
  }
}

const skip = process.platform === 'win32' && 'the fake gh is a shell script'

test('a first attempt builds without asking', { skip }, () => {
  const { status, stderr } = guard('1', 'exit 1')
  assert.equal(status, 0)
  assert.equal(stderr, '')
})

test('a rerun builds where nothing was collected', { skip }, () => {
  const { status, stdout, stderr } = guard('2', 'echo 0')
  assert.equal(status, 0)
  assert.match(stdout, /attempt 2 builds the native packages/)
  assert.match(
    stderr,
    /repos\/owner\/repo\/actions\/runs\/42\/artifacts\?name=native-packs-42 /,
  )
})

test('a rerun keeps what was collected, and says why', { skip }, () => {
  const { status, stdout } = guard('2', 'echo 1')
  assert.equal(status, 1)
  assert.match(stdout, /^::error title=[^:]+::.*native-packs-42/)
})

test('a rerun that cannot tell fails', { skip }, () => {
  assert.notEqual(guard('2', 'exit 1').status, 0)
  const { status, stdout } = guard('2', 'echo')
  assert.equal(status, 1)
  assert.match(stdout, /did not say/)
})
