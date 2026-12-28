import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import { ownRepositoryEnv } from './git-env'

describe('ownRepositoryEnv', () => {
  let directory: string

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'devup-git-env-'))
  })

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it('leaves out the variables that name another repository', () => {
    expect(
      ownRepositoryEnv(
        { GIT_AUTHOR_DATE: 'date' },
        {
          GIT_DIR: 'elsewhere/.git',
          GIT_INDEX_FILE: 'elsewhere/.git/index',
          GIT_WORK_TREE: 'elsewhere',
          PATH: 'path',
        },
      ),
    ).toEqual({ GIT_AUTHOR_DATE: 'date', PATH: 'path' })
  })

  it('keeps the environment of the process by default', () => {
    // Windows exposes PATH case-insensitively, but copying process.env
    // preserves the original spelling (often "Path") in a plain object.
    const key = Object.keys(process.env).find(
      (name) => name.toUpperCase() === 'PATH',
    )
    expect(key).toBeDefined()
    expect(ownRepositoryEnv()[key!]).toBe(process.env.PATH)
  })

  it('lets git work on the repository of its own directory', () => {
    // Given: the environment of a hook of another repository
    const other = join(directory, 'other')
    const hook = {
      ...process.env,
      GIT_DIR: join(other, '.git'),
      GIT_INDEX_FILE: join(other, '.git', 'index'),
    }
    const own = join(directory, 'own')
    const git = (...args: string[]) =>
      spawnSync('git', args, {
        cwd: directory,
        encoding: 'utf8',
        env: ownRepositoryEnv({}, hook),
      }).stdout.trim()
    // When
    git('init', '-q', own)
    // Then: the repository is the one asked for, and no other was made
    expect(
      realpathSync.native(git('-C', own, 'rev-parse', '--show-toplevel')),
    ).toBe(realpathSync.native(own))
    expect(git('-C', own, 'rev-parse', '--is-bare-repository')).toBe('false')
    expect(git('-C', other, 'rev-parse', '--git-dir')).toBe('')
  })
})
