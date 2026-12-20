import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
  addToDevHistory,
  DEV_HISTORY_COLUMNS,
  devHistoryEntry,
  devPolicy,
  devRatio,
  devReport,
  devTable,
  devTolerance,
  editColor,
  editedSource,
  evaluateDev,
  KEPT_DEV_CALIBRATION_RUNS,
  METRICS,
  MIN_DEV_TOLERANCE,
  MIN_SLACK_MS,
  nextDevBaseline,
  pageReloads,
  rgb,
  summarizeSessions,
} from '../../../../benchmark-dev-gate.js'
import { ownRepositoryEnv } from './git-env'

type Metric = 'ready' | 'styled' | 'hmr'
interface Summary {
  samples: number[]
  median: number
  min: number
  max: number
}
type Row = Record<Metric, Summary> & { reloads: number }
interface Policy {
  rounds: number
  warmupRounds: number
  edits: number
  warmupEdits: number
}
interface Session {
  target: string
  round: number
  edits: { ms: number; reloads: number }[]
}
interface Run {
  run: { id: string | null; commit: string | null; date: string }
  policy: Policy
  rows: Record<string, Row>
  sessions?: Session[]
}

const manifest = {
  rounds: 3,
  warmupRounds: 1,
  edits: 3,
  warmupEdits: 1,
  targets: [
    { name: 'tailwind', bundler: 'vite' },
    { name: 'devup-ui', bundler: 'vite', control: 'tailwind', gate: true },
    { name: 'devup-ui-extra', bundler: 'vite', control: 'tailwind' },
    { name: 'missing', bundler: 'vite' },
  ],
}
const policy = devPolicy(manifest)

const summary = (median: number): Summary => ({
  samples: [median],
  median,
  min: median,
  max: median,
})
const row = (ready: number, styled: number, hmr: number): Row => ({
  ready: summary(ready),
  styled: summary(styled),
  hmr: summary(hmr),
  reloads: 0,
})
const runOf = (rows: Record<string, Row>, extra: Partial<Run> = {}): Run => ({
  run: { id: '7', commit: 'abc', date: '2026-12-09T00:00:00.000Z' },
  policy,
  rows,
  ...extra,
})
const base = runOf({
  tailwind: row(1000, 2000, 100),
  'devup-ui': row(1100, 1800, 80),
  'devup-ui-extra': row(1000, 1000, 100),
})

describe('editedSource', () => {
  it('replaces the anchor with the colored replacement', () => {
    expect(
      editedSource(
        '<Box bg="$text" />',
        ['bg="$text"', 'bg="{color}"'],
        '#123456',
      ),
    ).toBe('<Box bg="#123456" />')
  })

  it('throws when the anchor is missing', () => {
    expect(() =>
      editedSource('<Box />', ['bg="$text"', 'x'], '#000000'),
    ).toThrow('the edit anchor "bg=\\"$text\\"" is missing')
  })
})

describe('colors', () => {
  it('gives every edit of a run its own color', () => {
    const colors = new Set<string>()
    for (let session = 0; session < 60; session++)
      for (let edit = 0; edit < 10; edit++) colors.add(editColor(session, edit))
    expect(colors.size).toBe(600)
    expect(editColor(0, 0)).toBe('#203040')
  })

  it('formats a color as getComputedStyle reports it', () => {
    expect(rgb('#203040')).toBe('rgb(32, 48, 64)')
  })
})

describe('summarizeSessions', () => {
  it('drops the warm-up rounds and edits and takes the medians', () => {
    const rows = summarizeSessions(
      [
        {
          target: 'a',
          round: 0,
          ready: 1,
          styled: 1,
          edits: [{ ms: 1, reloads: 1 }],
        },
        {
          target: 'a',
          round: 1,
          ready: 100,
          styled: 300,
          edits: [
            { ms: 999, reloads: 1 },
            { ms: 10, reloads: 0 },
            { ms: 30, reloads: 1 },
          ],
        },
        {
          target: 'a',
          round: 2,
          ready: 200,
          styled: 500,
          edits: [
            { ms: 999, reloads: 0 },
            { ms: 20, reloads: 0 },
            { ms: 40, reloads: 0 },
          ],
        },
      ],
      1,
      1,
    )
    expect(rows).toEqual({
      a: {
        ready: { samples: [100, 200], median: 150, min: 100, max: 200 },
        styled: { samples: [300, 500], median: 400, min: 300, max: 500 },
        hmr: { samples: [10, 30, 20, 40], median: 25, min: 10, max: 40 },
        reloads: 1,
      },
    })
  })
})

describe('tolerance', () => {
  it('is at least the minimum', () => {
    expect(devTolerance([1, 1, 1])).toBe(MIN_DEV_TOLERANCE)
  })

  it('is twice the spread of a noisy calibration', () => {
    expect(devTolerance([1, 1.25, 1.5])).toBeCloseTo(0.8)
  })
})

describe('baseline and gate', () => {
  const baseline = nextDevBaseline(base, manifest, undefined)

  it('calibrates only the gated rows against their control', () => {
    expect(Object.keys(baseline.rows)).toEqual(['devup-ui'])
    expect(baseline.policy).toEqual(policy)
    expect(baseline.rows['devup-ui'].control).toBe('tailwind')
    expect(baseline.rows['devup-ui'].styled).toEqual({
      ratio: 0.9,
      calibration: [0.9],
      tolerance: MIN_DEV_TOLERANCE,
    })
    expect(devRatio(base, 'devup-ui', 'tailwind', 'hmr')).toBe(0.8)
  })

  it('keeps the calibration of the same control, capped', () => {
    let next = baseline
    for (let i = 0; i < KEPT_DEV_CALIBRATION_RUNS + 2; i++)
      next = nextDevBaseline(base, manifest, next)
    expect(next.rows['devup-ui'].ready.calibration).toHaveLength(
      KEPT_DEV_CALIBRATION_RUNS,
    )
    const moved = nextDevBaseline(
      base,
      {
        ...manifest,
        targets: [
          {
            name: 'devup-ui',
            bundler: 'vite',
            control: 'devup-ui-extra',
            gate: true,
          },
        ],
      },
      next,
    )
    expect(moved.rows['devup-ui'].ready.calibration).toEqual([1.1])
  })

  it('passes a run like the baseline', () => {
    const evaluation = evaluateDev(base, baseline)
    expect(evaluation).toEqual({
      results: [{ target: 'devup-ui', failures: [] }],
      failed: false,
    })
    expect(devReport(base, baseline, evaluation)).toBe(
      'ok   devup-ui vs tailwind: ready 1,100 ms 1.100x (baseline 1.100x ±25%), styled 1,800 ms 0.900x (baseline 0.900x ±25%), hmr 80 ms 0.800x (baseline 0.800x ±25%)',
    )
  })

  it('fails a metric over the tolerance and the slack', () => {
    const slow = runOf({ ...base.rows, 'devup-ui': row(1100, 1800, 200) })
    const evaluation = evaluateDev(slow, baseline)
    expect(evaluation.failed).toBe(true)
    expect(evaluation.results[0].failures).toEqual([
      'hmr is 2.000x tailwind, over the limit 1.000x (baseline 0.800x + 25%)',
    ])
    expect(devReport(slow, baseline, evaluation)).toContain(
      'FAIL devup-ui vs tailwind:',
    )
  })

  it('passes a ratio over the tolerance within the slack', () => {
    const fast = runOf({
      tailwind: row(1000, 2000, 10),
      'devup-ui': row(1100, 1800, 10 + MIN_SLACK_MS),
    })
    expect(evaluateDev(fast, baseline).failed).toBe(false)
  })

  it('fails a row whose plain style edits reloaded the page', () => {
    const reloaded = runOf({
      ...base.rows,
      'devup-ui': { ...row(1100, 1800, 80), reloads: 2 },
    })
    expect(pageReloads(reloaded, 'devup-ui')).toBe(2)
    const evaluation = evaluateDev(reloaded, baseline)
    expect(evaluation.failed).toBe(true)
    expect(evaluation.results[0].failures).toEqual([
      '2 plain style edits reloaded the page instead of updating it',
    ])
    expect(devReport(reloaded, baseline, evaluation)).toContain(
      'FAIL devup-ui vs tailwind:',
    )
  })

  it('counts the reloads of every edit of a session, warm-up ones included', () => {
    const session = (target: string, round: number, reloads: number[]) => ({
      target,
      round,
      edits: reloads.map((count) => ({ ms: 10, reloads: count })),
    })
    // The rows count only the measured edits: none of them reloaded
    const warmup = runOf(base.rows, {
      sessions: [
        session('devup-ui', 0, [0, 0]),
        session('devup-ui', 1, [1, 0]),
        session('tailwind', 1, [1, 1]),
      ],
    })
    expect(pageReloads(warmup, 'devup-ui')).toBe(1)
    expect(evaluateDev(warmup, baseline).results[0].failures).toEqual([
      '1 plain style edit reloaded the page instead of updating it',
    ])
    const steady = runOf(base.rows, {
      sessions: [session('devup-ui', 0, [0]), session('tailwind', 0, [1])],
    })
    expect(evaluateDev(steady, baseline).failed).toBe(false)
  })

  it('fails a missing row and another policy', () => {
    const missing = runOf(
      { tailwind: base.rows.tailwind },
      { policy: { ...policy, edits: 9 } },
    )
    const evaluation = evaluateDev(missing, baseline)
    expect(evaluation.results).toEqual([
      {
        target: '(policy)',
        failures: [
          `the run was measured with ${JSON.stringify({ ...policy, edits: 9 })}, the baseline with ${JSON.stringify(policy)}`,
        ],
      },
      { target: 'devup-ui', failures: ['missing from the run'] },
    ])
    expect(devReport(missing, baseline, evaluation)).toBe(
      `FAIL (policy): the run was measured with ${JSON.stringify({ ...policy, edits: 9 })}, the baseline with ${JSON.stringify(policy)}\nFAIL devup-ui: missing from the run`,
    )
    const extraKey = runOf(base.rows, {
      policy: { ...policy, extra: 1 } as Policy,
    })
    expect(evaluateDev(extraKey, baseline).failed).toBe(true)
  })
})

describe('devTable', () => {
  it('shows every measured row and the ratios of the controlled rows', () => {
    expect(devTable(base, manifest)).toBe(
      [
        '| Target | Bundler | Ready | First styled page | HMR (plain edit) | Page reloads |',
        '| --- | --- | --: | --: | --: | --: |',
        '| tailwind | vite | 1,000 ms | 2,000 ms | 100 ms | 0 |',
        '| devup-ui | vite | 1,100 ms (1.10x) | 1,800 ms (0.90x) | 80 ms (0.80x) | 0 |',
        '| devup-ui-extra | vite | 1,000 ms (1.00x) | 1,000 ms (0.50x) | 100 ms (1.00x) | 0 |',
      ].join('\n'),
    )
    const noControl = runOf({ 'devup-ui': base.rows['devup-ui'] })
    expect(devTable(noControl, manifest)).toContain(
      '| devup-ui | vite | 1,100 ms | 1,800 ms | 80 ms | 0 |',
    )
  })
})

describe('history', () => {
  const baseline = nextDevBaseline(base, manifest, undefined)

  it('records the medians and the verdict', () => {
    const entry = devHistoryEntry(base, baseline, '2026-12-09T00:00:00.000Z')
    expect(entry).toEqual({
      sha: 'abc',
      run: '7',
      committedAt: '2026-12-09T00:00:00.000Z',
      measuredAt: '2026-12-09T00:00:00.000Z',
      policy,
      gate: 'pass',
      regressions: [],
      rows: {
        tailwind: [1000, 2000, 100],
        'devup-ui': [1100, 1800, 80],
        'devup-ui-extra': [1000, 1000, 100],
      },
    })
    const slow = runOf({ ...base.rows, 'devup-ui': row(5000, 1800, 80) })
    const failed = devHistoryEntry(slow, baseline, 'x')
    expect(failed.gate).toBe('fail')
    expect(failed.regressions).toEqual(['devup-ui'])
  })

  it('replaces a re-run of a commit and keeps commit order, capped', () => {
    const entry = (sha: string, committedAt: string) => ({
      ...devHistoryEntry(base, baseline, committedAt),
      sha,
    })
    let history = addToDevHistory(undefined, entry('b', '2026-12-02'))
    history = addToDevHistory(history, entry('a', '2026-12-01'))
    history = addToDevHistory(history, entry('b', '2026-12-02'))
    expect(history.columns).toEqual(DEV_HISTORY_COLUMNS)
    expect(DEV_HISTORY_COLUMNS).toEqual(METRICS)
    expect(history.entries.map((kept) => kept.sha)).toEqual(['a', 'b'])
    expect(
      addToDevHistory(history, entry('c', '2026-12-03'), 2).entries.map(
        (kept) => kept.sha,
      ),
    ).toEqual(['b', 'c'])
  })
})

describe('benchmark dev check CLI', () => {
  const ROOT = resolve(import.meta.dir, '../../../..')
  let directory: string

  const git = (...args: string[]) =>
    spawnSync(
      'git',
      ['-c', 'user.name=test', '-c', 'user.email=test@test', ...args],
      {
        cwd: directory,
        encoding: 'utf8',
        env: ownRepositoryEnv({
          GIT_COMMITTER_DATE: '2026-12-01T00:00:00Z',
          GIT_AUTHOR_DATE: '2026-12-01T00:00:00Z',
        }),
      },
    ).stdout.trim()
  const write = (file: string, value: unknown) =>
    writeFileSync(join(directory, file), JSON.stringify(value))
  const read = (file: string) =>
    JSON.parse(readFileSync(join(directory, file), 'utf8'))
  const check = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(ROOT, 'benchmark-dev-check.js'), ...args],
      {
        cwd: directory,
        encoding: 'utf8',
        timeout: 20_000,
        env: ownRepositoryEnv({
          GITHUB_STEP_SUMMARY: join(directory, 'summary.md'),
        }),
      },
    )

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'devup-benchmark-dev-'))
    write('benchmark-dev-manifest.json', manifest)
  })

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it('writes a baseline, then passes a run like it and fails a slower one', () => {
    write('benchmark-dev-run.json', base)
    expect(check('--write-baseline').status).toBe(0)
    expect(read('benchmark-dev-baseline.json').rows['devup-ui'].hmr).toEqual({
      ratio: 0.8,
      calibration: [0.8],
      tolerance: MIN_DEV_TOLERANCE,
    })
    expect(check('--write-baseline').status).toBe(0)
    expect(
      read('benchmark-dev-baseline.json').rows['devup-ui'].hmr.calibration,
    ).toEqual([0.8, 0.8])

    const passed = check()
    expect(passed.status).toBe(0)
    expect(passed.stdout).toContain('no regression beyond the measured noise')
    expect(readFileSync(join(directory, 'summary.md'), 'utf8')).toContain(
      '| devup-ui | vite | 1,100 ms (1.10x)',
    )

    write(
      'benchmark-dev-run.json',
      runOf({ ...base.rows, 'devup-ui': row(1100, 1800, 400) }),
    )
    const failed = check()
    expect(failed.status).toBe(1)
    expect(failed.stderr).toContain('regressed beyond the measured noise')
  })

  it('fails a run in which a Devup UI edit reloaded the page', () => {
    write('benchmark-dev-run.json', base)
    expect(check('--write-baseline').status).toBe(0)
    write(
      'benchmark-dev-run.json',
      runOf({
        ...base.rows,
        'devup-ui': { ...row(1100, 1800, 80), reloads: 1 },
      }),
    )
    const failed = check()
    expect(failed.status).toBe(1)
    expect(failed.stdout).toContain(
      '1 plain style edit reloaded the page instead of updating it',
    )
    expect(failed.stderr).toContain('a reload is never accepted')
  })

  it('records a run in the history with the baseline of its commit', () => {
    git('init', '-q')
    write('benchmark-dev-run.json', base)
    expect(check('--write-baseline').status).toBe(0)
    git('add', 'benchmark-dev-baseline.json')
    git('commit', '-q', '-m', 'baseline')
    const sha = git('rev-parse', 'HEAD')
    // A later baseline that the run would fail
    write('benchmark-dev-baseline.json', {
      ...read('benchmark-dev-baseline.json'),
      policy: { ...policy, edits: 9 },
    })
    write(
      'benchmark-dev-run.json',
      runOf(base.rows, { run: { ...base.run, commit: sha } }),
    )

    expect(check('--record').status).toBe(0)
    expect(read('benchmark/dev-history.json').entries).toMatchObject([
      { sha, committedAt: '2026-12-01T00:00:00.000Z', gate: 'pass' },
    ])
    expect(check('--record').status).toBe(0)
    expect(read('benchmark/dev-history.json').entries).toHaveLength(1)
  })

  it('falls back to the current baseline for a commit without one', () => {
    git('init', '-q')
    git('commit', '-q', '--allow-empty', '-m', 'empty')
    write(
      'benchmark-dev-run.json',
      runOf(base.rows, {
        run: { ...base.run, commit: git('rev-parse', 'HEAD') },
      }),
    )
    expect(check('--write-baseline').status).toBe(0)
    expect(check('--record').status).toBe(0)
    expect(existsSync(join(directory, 'benchmark/dev-history.json'))).toBe(true)
  })

  it('refuses to record a run without a commit', () => {
    write(
      'benchmark-dev-run.json',
      runOf(base.rows, { run: { ...base.run, commit: null } }),
    )
    const result = check('--record')
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('names no commit')
  })
})

describe('checked files', () => {
  it('formats the dev baseline exactly as it writes it', async () => {
    const { formatJson } = await import('../../../../benchmark-record.js')
    const text = readFileSync(
      resolve(import.meta.dir, '../../../../benchmark-dev-baseline.json'),
      'utf8',
    ).replaceAll('\r\n', '\n')
    expect(formatJson(JSON.parse(text))).toBe(text)
  })
})
