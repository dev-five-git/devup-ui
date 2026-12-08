// Dev-server benchmark of every target in benchmark-dev-manifest.json: how
// soon the dev server is ready, how soon the first page shows its styles, and
// how soon a plain style edit shows up in that page. The metrics and the
// regression rule are described in benchmark-dev-gate.js.
//
// Every session starts the dev server cold (the bundler caches and df/ are
// removed), opens the page in headless Chromium and waits until the computed
// font size of [data-testid=box] is the styled 32px. It then rewrites the
// style of that element `edits` times, each time with a color no session has
// used, and times the write until the page computes that color. A script in the
// page checks the computed style whenever the DOM changes, a stylesheet loads
// or a frame is drawn, and stamps each change, so the time does not depend on
// how often this script asks for it. The edited file is restored after every
// session.
//
//   bun benchmark-dev.js     writes benchmark-dev-run.json
//
// BENCH_DEV_TARGETS=a,b limits a local run to some targets, and
// BENCH_DEV_ROUNDS=n changes its rounds (a run of other rounds is not compared
// with the baseline).
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

import { chromium } from '@playwright/test'

import {
  devPolicy,
  devTable,
  editColor,
  editedSource,
  rgb,
  summarizeSessions,
} from './benchmark-dev-gate.js'
import { roundOrder } from './benchmark-gate.js'

const manifest = JSON.parse(readFileSync('benchmark-dev-manifest.json', 'utf8'))
if (process.env.BENCH_DEV_ROUNDS)
  manifest.rounds = Number(process.env.BENCH_DEV_ROUNDS)
const policy = devPolicy(manifest)
const SETTLE_MS = 1000
const TIMEOUT_MS = 180_000
const BASE_PORT = 4300

const BUNDLERS = {
  'next-turbopack': {
    bin: ['next', 'next'],
    args: (port) => ['dev', '--port', port],
    ready: /Ready in/,
    caches: ['.next'],
  },
  'next-webpack': {
    bin: ['next', 'next'],
    args: (port) => ['dev', '--webpack', '--port', port],
    ready: /Ready in/,
    caches: ['.next'],
  },
  vite: {
    bin: ['vite', 'vite'],
    args: (port) => ['--port', port, '--strictPort'],
    ready: /ready in/i,
    caches: ['node_modules/.vite'],
  },
  rsbuild: {
    bin: ['@rsbuild/core', 'rsbuild'],
    args: (port) => ['dev', '--port', port],
    ready: /built in/i,
    caches: ['node_modules/.cache', 'dist'],
  },
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The script of a package's bin as an app resolves it */
function binary(app, [name, bin]) {
  let directory = app
  for (;;) {
    const dir = join(directory, 'node_modules', name)
    if (existsSync(join(dir, 'package.json'))) {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      return join(dir, typeof pkg.bin === 'string' ? pkg.bin : pkg.bin[bin])
    }
    if (dirname(directory) === directory)
      throw new Error(`${name} is not installed for ${app}`)
    directory = dirname(directory)
  }
}

function stop(child) {
  try {
    if (process.platform === 'win32')
      execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      })
    // The dev server runs in a process group of its own (`detached`)
    else process.kill(-child.pid, 'SIGKILL')
  } catch {
    // already gone
  }
}

// Runs in the page before any of its scripts: stamps every change of the
// computed style of the measured element
function watchStyle() {
  const log = []
  window.__devBench = log
  let last = ''
  const check = () => {
    const element = document.querySelector('[data-testid=box]')
    if (!element) return
    const style = getComputedStyle(element)
    const state = `${style.fontSize} ${style.backgroundColor}`
    if (state === last) return
    last = state
    log.push({
      t: Date.now(),
      fontSize: style.fontSize,
      background: style.backgroundColor,
    })
  }
  let queued = false
  const schedule = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      check()
    })
  }
  new MutationObserver(schedule).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  })
  // A stylesheet's load event does not bubble, but it reaches a capturing listener
  document.addEventListener('load', schedule, true)
  const frame = () => {
    check()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

/** The first change stamped at or after `since` that `matches` */
async function waitForStyle(page, since, matches, what) {
  const until = Date.now() + TIMEOUT_MS
  while (Date.now() < until) {
    // The page may be reloading; its log starts again
    const log = await page.evaluate(() => window.__devBench).catch(() => null)
    const entry = log?.find((change) => change.t >= since && matches(change))
    if (entry) return entry
    await sleep(20)
  }
  throw new Error(`timed out waiting for ${what}`)
}

async function session(browser, target, round, index) {
  const bundler = BUNDLERS[target.bundler]
  const app = join(process.cwd(), 'benchmark', target.app)
  const file = join(app, target.file)
  const original = readFileSync(file, 'utf8')
  for (const cache of [...bundler.caches, 'df'])
    rmSync(join(app, cache), { recursive: true, force: true })

  const port = String(BASE_PORT + (index % 200))
  let output = ''
  const start = Date.now()
  const child = spawn(
    process.execPath,
    [binary(app, bundler.bin), ...bundler.args(port)],
    {
      cwd: app,
      detached: process.platform !== 'win32',
      env: {
        ...process.env,
        BROWSER: 'none',
        FORCE_COLOR: '0',
        NEXT_TELEMETRY_DISABLED: '1',
        NO_COLOR: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  child.stdout.on('data', (data) => (output += data))
  child.stderr.on('data', (data) => (output += data))
  const context = await browser.newContext()
  try {
    while (!bundler.ready.test(stripVTControlCharacters(output))) {
      if (child.exitCode !== null)
        throw new Error(`the dev server exited:\n${output}`)
      if (Date.now() - start > TIMEOUT_MS)
        throw new Error(`the dev server did not start:\n${output}`)
      await sleep(5)
    }
    const ready = Date.now() - start

    await context.addInitScript(watchStyle)
    const page = await context.newPage()
    let loads = 0
    page.on('load', () => loads++)
    await page.goto(`http://localhost:${port}/`, {
      waitUntil: 'commit',
      timeout: TIMEOUT_MS,
    })
    const styledAt = await waitForStyle(
      page,
      start,
      (change) => change.fontSize === '32px',
      'the styled page',
    )
    const styled = styledAt.t - start
    await page.waitForLoadState('load')
    await sleep(SETTLE_MS)

    const edits = []
    for (let edit = 0; edit < manifest.edits; edit++) {
      const color = editColor(index, edit)
      const loadsBefore = loads
      const written = Date.now()
      writeFileSync(file, editedSource(original, target.edit, color))
      const applied = await waitForStyle(
        page,
        written,
        (change) => change.background === rgb(color),
        `edit ${edit} (${color})`,
      )
      await sleep(SETTLE_MS)
      edits.push({ ms: applied.t - written, reloads: loads - loadsBefore })
    }
    return { target: target.name, round, ready, styled, edits }
  } finally {
    await context.close()
    stop(child)
    writeFileSync(file, original)
    await sleep(500)
  }
}

/** `ubuntu-26.04` from /etc/os-release, or null off Linux */
function runnerName() {
  if (!existsSync('/etc/os-release')) return null
  const release = Object.fromEntries(
    readFileSync('/etc/os-release', 'utf8')
      .split('\n')
      .map((line) => line.match(/^(\w+)="?([^"]*)"?$/)?.slice(1))
      .filter(Boolean),
  )
  return release.ID && release.VERSION_ID
    ? `${release.ID}-${release.VERSION_ID}`
    : null
}

const only = process.env.BENCH_DEV_TARGETS?.split(',')
const targets = manifest.targets.filter(
  (target) => !only || only.includes(target.name),
)
const browser = await chromium.launch()
const sessions = []
const began = Date.now()
try {
  let index = 0
  for (let round = 0; round < manifest.rounds; round++) {
    for (const name of roundOrder(
      targets.map((target) => target.name),
      round,
      manifest.rounds,
    )) {
      const target = targets.find((entry) => entry.name === name)
      // One retry, with fresh colors, for a session that could not finish
      let result
      try {
        result = await session(browser, target, round, index++)
      } catch (error) {
        console.warn(`${name} round ${round} failed, retrying: ${error}`)
        result = await session(browser, target, round, index++)
      }
      sessions.push(result)
      console.info(
        `${name} round ${round}: ready ${result.ready} ms, styled ${result.styled} ms, hmr ${result.edits.map((edit) => edit.ms + (edit.reloads ? ' (reload)' : '')).join(', ')} ms`,
      )
    }
  }
} finally {
  await browser.close()
}

const rows = summarizeSessions(
  sessions,
  manifest.warmupRounds,
  manifest.warmupEdits,
)
const run = {
  run: {
    id: process.env.GITHUB_RUN_ID ?? null,
    commit: process.env.GITHUB_SHA ?? null,
    date: new Date().toISOString(),
    runner: runnerName(),
    minutes: Math.round((Date.now() - began) / 600) / 100,
  },
  policy,
  rows,
  sessions,
}
writeFileSync('benchmark-dev-run.json', JSON.stringify(run, null, 2) + '\n')
console.info(`\n${devTable(run, manifest)}\n\n${run.run.minutes} minutes`)
