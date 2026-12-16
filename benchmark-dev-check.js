// Compares benchmark-dev-run.json (written by `bun benchmark-dev.js`) with the
// checked baseline and fails on a regression, or when a Devup UI dev server
// reloaded the page on a plain style edit. The rule is in
// benchmark-dev-gate.js.
//
//   bun benchmark-dev-check.js                   compare, exit 1 on a regression
//   bun benchmark-dev-check.js --write-baseline  add this run to the calibration and rewrite benchmark-dev-baseline.json
//   bun benchmark-dev-check.js --record          add this run to benchmark/dev-history.json (CI, after a push to main)
//
// A change that makes a dev server slower on purpose runs `--write-baseline` on
// a CI run's `benchmark-dev-run` artifact and commits the baseline in the same
// pull request. The table of the run also goes to the job summary on CI.
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'

import {
  addToDevHistory,
  devHistoryEntry,
  devReport,
  devTable,
  evaluateDev,
  nextDevBaseline,
} from './benchmark-dev-gate.js'
import { formatJson } from './benchmark-record.js'

const BASELINE = 'benchmark-dev-baseline.json'
const HISTORY = 'benchmark/dev-history.json'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))

const manifest = read('benchmark-dev-manifest.json')
const run = read('benchmark-dev-run.json')

if (process.argv.includes('--write-baseline')) {
  const previous = existsSync(BASELINE) ? read(BASELINE) : undefined
  writeFileSync(BASELINE, formatJson(nextDevBaseline(run, manifest, previous)))
  console.info(`${BASELINE} rewritten`)
} else if (process.argv.includes('--record')) {
  const measured = run.run.commit
  if (!measured) throw new TypeError('benchmark-dev-run.json names no commit')
  // The gate verdict uses the baseline the measured commit was checked against
  let baseline
  try {
    baseline = JSON.parse(
      execFileSync('git', ['show', `${measured}:${BASELINE}`], {
        encoding: 'utf8',
      }),
    )
  } catch {
    baseline = read(BASELINE)
  }
  const committedAt = new Date(
    Number(
      execFileSync('git', ['show', '-s', '--format=%ct', measured], {
        encoding: 'utf8',
      }).trim(),
    ) * 1000,
  ).toISOString()
  const history = existsSync(HISTORY) ? read(HISTORY) : undefined
  mkdirSync(dirname(HISTORY), { recursive: true })
  writeFileSync(
    HISTORY,
    formatJson(
      addToDevHistory(history, devHistoryEntry(run, baseline, committedAt)),
    ),
  )
  console.info(`${HISTORY} updated`)
} else {
  const table = devTable(run, manifest)
  console.info(table)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Dev server benchmark\n\nMedians; the ratios are to the Tailwind app of the same bundler.\n\n${table}\n`,
    )
  const baseline = read(BASELINE)
  const evaluation = evaluateDev(run, baseline)
  console.info('\n' + devReport(run, baseline, evaluation))
  if (evaluation.failed) {
    console.error(
      '\nbenchmark-dev-check: a Devup UI dev server regressed beyond the measured noise or reloaded the page on a plain style edit (rule: benchmark-dev-gate.js). If a slowdown is intended, add this run to the baseline with `bun benchmark-dev-check.js --write-baseline` in the same pull request; a reload is never accepted.',
    )
    process.exit(1)
  }
  console.info('\nbenchmark-dev-check: no regression beyond the measured noise')
}
