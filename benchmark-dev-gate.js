// The rules of the dev-server benchmark (`benchmark-dev.js`), kept free of
// file, process and browser access so they can be tested.
//
// Every target of benchmark-dev-manifest.json is a dev server (Next.js with
// Turbopack or Webpack, Vite, Rsbuild) of one benchmark app, and each Devup UI
// target names the Tailwind app of the same bundler as its `control`. A session
// starts the dev server cold (its caches removed) and measures
//   ready   spawn -> the dev server prints that it is ready
//   styled  spawn -> the page in a headless browser has the styles applied
//   hmr     write of a plain style edit -> the new style applied in the page
//           (one value per edit, the first `warmupEdits` of a session dropped)
// Sessions run in rounds, each round in a different order (`roundOrder`), and
// the first `warmupRounds` rounds are dropped. A row is the median of its
// samples.
//
// The gate compares every metric of a gated row as a ratio to its control in
// the same run, because the shared runner drifts between runs far more than
// the ratio does. A metric fails when
//   ratio > baseline ratio * (1 + tolerance)
// and the row is also slower than that limit allows by more than
// MIN_SLACK_MS, so a few milliseconds of scheduling cannot fail an HMR update
// that takes tens of them. The tolerance is at least MIN_DEV_TOLERANCE and at
// least SPREAD_FACTOR times the spread the ratio showed over the calibration
// runs stored with the baseline (benchmark-dev-baseline.json).
//
// A gated row also fails when any of its plain style edits, warm-up edits and
// rounds included, reloaded the page instead of updating it in place: that
// loses the page's state, whatever the time.

import { median, relativeSpread, SPREAD_FACTOR } from './benchmark-gate.js'

export const METRICS = ['ready', 'styled', 'hmr']
export const MIN_DEV_TOLERANCE = 0.25
export const MIN_SLACK_MS = 20
export const KEPT_DEV_CALIBRATION_RUNS = 10
export const DEV_HISTORY_LIMIT = 500
export const DEV_HISTORY_COLUMNS = METRICS

/** The source of a session's edit `index`: the edit's `from` replaced by its `to` with a color */
export function editedSource(original, edit, color) {
  const [from, to] = edit
  if (!original.includes(from))
    throw new TypeError(`the edit anchor ${JSON.stringify(from)} is missing`)
  return original.replace(from, to.replace('{color}', color))
}

/**
 * The color of edit `index` of session `session`: distinct for every edit of a
 * run, so no edit restores a style the dev server has already produced
 */
export function editColor(session, index) {
  const value = (0x203040 + session * 0x0b0503 + index * 0x010709) & 0xffffff
  return '#' + value.toString(16).padStart(6, '0')
}

/** `#rrggbb` as getComputedStyle reports it */
export function rgb(color) {
  const value = parseInt(color.slice(1), 16)
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`
}

function summary(samples) {
  return {
    samples,
    median: median(samples),
    min: Math.min(...samples),
    max: Math.max(...samples),
  }
}

/**
 * The rows of a run from its sessions: `ready` and `styled` take one sample
 * per measured session, `hmr` one per measured edit
 */
export function summarizeSessions(sessions, warmupRounds, warmupEdits) {
  const rows = {}
  for (const session of sessions) {
    if (session.round < warmupRounds) continue
    const row = (rows[session.target] ??= {
      ready: [],
      styled: [],
      hmr: [],
      reloads: 0,
    })
    row.ready.push(session.ready)
    row.styled.push(session.styled)
    const measured = session.edits.slice(warmupEdits)
    row.hmr.push(...measured.map((edit) => edit.ms))
    row.reloads += measured.reduce((sum, edit) => sum + edit.reloads, 0)
  }
  return Object.fromEntries(
    Object.entries(rows).map(([target, row]) => [
      target,
      {
        ready: summary(row.ready),
        styled: summary(row.styled),
        hmr: summary(row.hmr),
        reloads: row.reloads,
      },
    ]),
  )
}

/**
 * How many plain style edits of a target reloaded the page: every edit of its
 * sessions, warm-up ones included, or the measured ones of its row in a run
 * stored without its sessions
 */
export function pageReloads(run, target) {
  if (!run.sessions) return run.rows[target].reloads
  return run.sessions
    .filter((session) => session.target === target)
    .reduce(
      (sum, session) =>
        sum + session.edits.reduce((edits, edit) => edits + edit.reloads, 0),
      0,
    )
}

/** The metric of a row as a ratio to its control in the same run */
export function devRatio(run, target, control, metric) {
  return run.rows[target][metric].median / run.rows[control][metric].median
}

export function devTolerance(calibration) {
  return Math.max(
    MIN_DEV_TOLERANCE,
    SPREAD_FACTOR * relativeSpread(calibration),
  )
}

/** The policy a run was measured with; runs of different policies are not compared */
export function devPolicy(manifest) {
  return {
    rounds: manifest.rounds,
    warmupRounds: manifest.warmupRounds,
    edits: manifest.edits,
    warmupEdits: manifest.warmupEdits,
  }
}

const samePolicy = (a, b) =>
  Object.keys(a).every((key) => a[key] === b[key]) &&
  Object.keys(b).every((key) => a[key] === b[key])

/** Checks a run against the baseline: one entry per gated row, and whether any failed */
export function evaluateDev(run, baseline) {
  const results = []
  if (!samePolicy(run.policy, baseline.policy))
    results.push({
      target: '(policy)',
      failures: [
        `the run was measured with ${JSON.stringify(run.policy)}, the baseline with ${JSON.stringify(baseline.policy)}`,
      ],
    })
  for (const [target, expected] of Object.entries(baseline.rows)) {
    const failures = []
    if (!run.rows[target] || !run.rows[expected.control]) {
      failures.push('missing from the run')
    } else {
      for (const metric of METRICS) {
        const { ratio, tolerance } = expected[metric]
        const measured = devRatio(run, target, expected.control, metric)
        const limit = ratio * (1 + tolerance)
        const control = run.rows[expected.control][metric].median
        const over = run.rows[target][metric].median - control * limit
        if (measured > limit && over > MIN_SLACK_MS)
          failures.push(
            `${metric} is ${measured.toFixed(3)}x ${expected.control}, over the limit ${limit.toFixed(3)}x (baseline ${ratio.toFixed(3)}x + ${(tolerance * 100).toFixed(0)}%)`,
          )
      }
      const reloads = pageReloads(run, target)
      if (reloads > 0)
        failures.push(
          `${reloads} plain style edit${reloads === 1 ? '' : 's'} reloaded the page instead of updating it`,
        )
    }
    results.push({ target, failures })
  }
  return { results, failed: results.some((entry) => entry.failures.length > 0) }
}

/** The baseline for this run: the stored calibration runs plus this one, and what they say */
export function nextDevBaseline(run, manifest, previous) {
  const rows = {}
  for (const target of manifest.targets.filter((entry) => entry.gate)) {
    const kept = previous?.rows[target.name]
    // Ratios to another control do not compare: a new control restarts the calibration
    const same = kept?.control === target.control
    const row = { control: target.control }
    for (const metric of METRICS) {
      const calibration = [
        ...(same ? kept[metric].calibration : []),
        devRatio(run, target.name, target.control, metric),
      ].slice(-KEPT_DEV_CALIBRATION_RUNS)
      row[metric] = {
        ratio: median(calibration),
        calibration,
        tolerance: devTolerance(calibration),
      }
    }
    rows[target.name] = row
  }
  return { policy: run.policy, rows }
}

const ms = (value) => `${Math.round(value).toLocaleString('en-US')} ms`

/**
 * A Markdown table of every row of a run, with the ratios to the controls and
 * how many measured edits reloaded the page instead of updating it
 */
export function devTable(run, manifest) {
  const lines = [
    '| Target | Bundler | Ready | First styled page | HMR (plain edit) | Page reloads |',
    '| --- | --- | --: | --: | --: | --: |',
  ]
  for (const target of manifest.targets) {
    const row = run.rows[target.name]
    if (!row) continue
    const cells = METRICS.map((metric) => {
      const value = ms(row[metric].median)
      return target.control && run.rows[target.control]
        ? `${value} (${devRatio(run, target.name, target.control, metric).toFixed(2)}x)`
        : value
    })
    lines.push(
      `| ${target.name} | ${target.bundler} | ${cells.join(' | ')} | ${row.reloads} |`,
    )
  }
  return lines.join('\n')
}

/** One line per gated row for the job log */
export function devReport(run, baseline, evaluation) {
  return evaluation.results
    .map(({ target, failures }) => {
      const expected = baseline.rows[target]
      const status = failures.length ? 'FAIL' : 'ok  '
      if (!expected || !run.rows[target] || !run.rows[expected.control])
        return `${status} ${target}: ${failures.join('; ')}`
      const metrics = METRICS.map((metric) => {
        const ratio = devRatio(run, target, expected.control, metric)
        const { ratio: base, tolerance } = expected[metric]
        return `${metric} ${ms(run.rows[target][metric].median)} ${ratio.toFixed(3)}x (baseline ${base.toFixed(3)}x ±${(tolerance * 100).toFixed(0)}%)`
      })
      return `${status} ${target} vs ${expected.control}: ${metrics.join(', ')}${failures.length ? '\n       ' + failures.join('\n       ') : ''}`
    })
    .join('\n')
}

/** The history entry of a run: the median of every metric of every row, and what the gate said */
export function devHistoryEntry(run, baseline, committedAt) {
  const evaluation = evaluateDev(run, baseline)
  return {
    sha: run.run.commit,
    run: run.run.id,
    committedAt,
    measuredAt: run.run.date,
    policy: run.policy,
    gate: evaluation.failed ? 'fail' : 'pass',
    regressions: evaluation.results
      .filter((result) => result.failures.length)
      .map((result) => result.target),
    rows: Object.fromEntries(
      Object.entries(run.rows).map(([target, row]) => [
        target,
        METRICS.map((metric) => Math.round(row[metric].median)),
      ]),
    ),
  }
}

/** The history with the entry added (replacing a re-run of its commit), in commit order, capped */
export function addToDevHistory(history, entry, limit = DEV_HISTORY_LIMIT) {
  const entries = [
    ...(history?.entries ?? []).filter((kept) => kept.sha !== entry.sha),
    entry,
  ]
    .toSorted((a, b) => a.committedAt.localeCompare(b.committedAt))
    .slice(-limit)
  return { columns: DEV_HISTORY_COLUMNS, entries }
}
