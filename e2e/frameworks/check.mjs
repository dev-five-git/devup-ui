// Starts the production server of each framework example named on the command
// line and checks, in Chromium, the styles the browser applies to the page the
// server renders: the theme, static and responsive styles, an imported style
// module and a hover selector. It then follows a client-side link to a route
// in another chunk, whose styles must apply without a reload, and loads that
// route directly. A browser error fails the check.
//
//   node e2e/frameworks/check.mjs react-router tanstack-start astro
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from '@playwright/test'

import { startStaticServer } from '../release/static-server.mjs'

const repository = fileURLToPath(new URL('../../', import.meta.url))

/** The computed styles every example renders on its first page, by test id */
const home = {
  layout: { display: 'flex', 'flex-direction': 'column', 'row-gap': '12px' },
  theme: { color: 'rgb(23, 57, 91)', 'font-weight': '700' },
  static: {
    'background-color': 'rgb(36, 104, 172)',
    'padding-top': '16px',
    'border-radius': '7px',
  },
  imported: { color: 'rgb(19, 87, 155)', 'padding-top': '9px' },
}

/** The computed styles of the route the link leads to, by test id */
const other = {
  other: { 'background-color': 'rgb(171, 205, 239)', 'padding-top': '8px' },
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  server.close()
  await once(server, 'close')
  return address.port
}

/** Run a production server script of an app until `close` */
async function startScript(app, script) {
  const port = await freePort()
  const child = spawn('bun', ['run', script], {
    cwd: join(repository, 'apps', app),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  const url = `http://127.0.0.1:${port}`
  const deadline = Date.now() + 30_000
  for (;;) {
    assert.equal(child.exitCode, null, `${app}: ${script} exited`)
    try {
      if ((await fetch(url)).ok) break
    } catch {
      // Not listening yet
    }
    assert.ok(Date.now() < deadline, `${app}: ${script} did not start`)
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return {
    url,
    async close() {
      if (child.exitCode !== null) return
      const exited = once(child, 'exit')
      if (process.platform === 'win32')
        spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'])
      else child.kill('SIGTERM')
      await exited
    },
  }
}

/** How each example is served */
const examples = {
  'react-router': () => startScript('react-router', 'start'),
  'tanstack-start': () => startScript('tanstack-start', 'start'),
  astro: () => startStaticServer(join(repository, 'apps/astro/dist')),
}

async function expectStyles(page, name, styles) {
  for (const [testId, expected] of Object.entries(styles)) {
    const element = page.getByTestId(testId)
    await element.waitFor()
    for (const [property, value] of Object.entries(expected))
      assert.equal(
        await element.evaluate(
          (node, propertyName) =>
            getComputedStyle(node).getPropertyValue(propertyName),
          property,
        ),
        value,
        `${name}: ${testId} ${property}`,
      )
  }
}

const names = process.argv.slice(2)
assert.ok(names.length, 'name the examples to check')
const browser = await chromium.launch({ headless: true })
try {
  for (const name of names) {
    const start = examples[name]
    assert.ok(start, `unknown example ${name}`)
    const server = await start()
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      assert.equal((await page.goto(server.url)).status(), 200)
      await expectStyles(page, name, home)
      const width = () =>
        page
          .getByTestId('responsive')
          .evaluate((node) => getComputedStyle(node).width)
      assert.equal(await width(), '200px', `${name}: responsive width`)
      await page.setViewportSize({ width: 320, height: 720 })
      assert.equal(await width(), '100px', `${name}: responsive mobile width`)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.getByTestId('static').hover()
      assert.equal(
        await page
          .getByTestId('static')
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        'rgb(17, 34, 51)',
        `${name}: hover`,
      )
      // A client-side navigation, where the framework has one
      await page.getByTestId('navigate').click()
      await expectStyles(page, `${name} (navigated)`, other)
      // The same route rendered by the server
      assert.equal((await page.goto(`${server.url}/other`)).status(), 200)
      await expectStyles(page, `${name} (loaded)`, other)
      assert.deepEqual(errors, [], `${name}: browser errors`)
      await page.close()
      console.info(`${name}: computed styles passed`)
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
}
