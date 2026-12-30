import * as fs from 'node:fs'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import * as http from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

import * as wasm from '@devup-ui/wasm'
import { afterEach, expect, it, spyOn } from 'bun:test'

import {
  type CoordinatorOptions,
  resetCoordinator,
  startCoordinator,
} from '../coordinator'
import { prewarmedOutput } from '../coordinator-client'
import {
  COORDINATOR_TOKEN_HEADER,
  formatPortFile,
  parsePortFile,
} from '../coordinator-port'
import loader, { resetInit } from '../loader'
import {
  MAX_SNAPSHOT_BYTES,
  sourceHash,
  workerSnapshot,
} from '../worker-prewarm'

function get(url: string, headers?: Record<string, string>) {
  return new Promise<{ status?: number; text: string }>((done, fail) => {
    http
      .get(url, { headers }, (res) => {
        const chunks: Buffer[] = []
        res.on('data', (b) => chunks.push(b))
        res.on('end', () => {
          const bytes = Buffer.concat(chunks)
          done({
            status: res.statusCode,
            text: (res.headers['content-encoding'] === 'gzip'
              ? gunzipSync(bytes)
              : bytes
            ).toString(),
          })
        })
      })
      .on('error', fail)
  })
}

const dirs: string[] = []
afterEach(() => {
  resetInit()
  resetCoordinator()
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true })
})

const source = 'const label = "안녕"'
const moduleKey = 'src/App.tsx'

async function start(overrides: Partial<CoordinatorOptions> = {}) {
  const dir = overrides.distDir ?? mkdtempSync(join(tmpdir(), 'devup-worker-'))
  if (!overrides.distDir) dirs.push(dir)
  const portFile = join(dir, 'coordinator.port')
  const server = startCoordinator({
    distDir: dir,
    wasm,
    package: '@devup-ui/react',
    cssDir: join(dir, 'css'),
    singleCss: false,
    sheetFile: join(dir, 'sheet.json'),
    classMapFile: join(dir, 'classMap.json'),
    fileMapFile: join(dir, 'fileMap.json'),
    importAliases: {},
    coordinatorPortFile: portFile,
    canonicalMap: {},
    watch: false,
    sourceMap: false,
    expectedBaseFiles: [moduleKey],
    prewarmedFiles: [moduleKey],
    prewarmedOutputs: new Map([
      [
        moduleKey,
        {
          source,
          code: 'import "./devup-ui-7.css"',
          dependencies: ['tokens.ts'],
          updatedBaseStyle: false,
        },
      ],
    ]),
    ...overrides,
  })
  for (let i = 0; i < 100 && !existsSync(portFile); i++)
    await new Promise((done) => setTimeout(done, 5))
  const { port, token } = parsePortFile(readFileSync(portFile, 'utf8'))
  return {
    dir,
    portFile,
    server,
    url: 'http://127.0.0.1:' + port + '/prewarm',
    headers: { [COORDINATOR_TOKEN_HEADER]: token! },
  }
}

function load(portFile: string, code = source, filename = moduleKey) {
  return new Promise<{ output: string; deps: string[] }>((done, fail) => {
    const deps: string[] = []
    const context = {
      resourcePath: resolve(filename),
      getOptions: () => ({ coordinatorPortFile: portFile, preload: true }),
      async: () => (error: Error | null, output: string) =>
        error ? fail(error) : done({ output, deps }),
      addDependency: (dep: string) => deps.push(dep),
    }
    loader.call(
      context as unknown as ThisParameterType<typeof loader>,
      Buffer.from(code),
      '',
    )
  })
}

it('shares one authenticated production request per worker and keeps dependency tracking', async () => {
  const { portFile, url, headers } = await start()
  expect((await get(url)).status).toBe(403)
  const snapshot = await get(url, headers)
  expect(snapshot.status).toBe(200)
  expect(snapshot.text).not.toContain('안녕')
  const calls = spyOn(http, 'request')
  try {
    const pair = await Promise.all([load(portFile), load(portFile)])
    for (const result of pair) {
      expect(result.output).toBe('import "./devup-ui.css?fileNum=7"')
      expect(result.deps).toEqual([portFile, resolve('tokens.ts')])
    }
    expect(calls).toHaveBeenCalledTimes(1)
    expect((await load(portFile, 'const other = 1')).output).toContain('other')
    expect(calls).toHaveBeenCalledTimes(2)
  } finally {
    calls.mockRestore()
  }
})

it('checks worker hits without reopening an unchanged port file', async () => {
  const { portFile } = await start()
  const first = await load(portFile)
  const read = spyOn(fs, 'readFileSync')
  const stat = spyOn(fs, 'statSync')
  try {
    expect(await Promise.all([load(portFile), load(portFile)])).toEqual([
      first,
      first,
    ])
    expect(stat.mock.calls.filter(([file]) => file === portFile)).toHaveLength(
      1,
    )
    expect(read.mock.calls.some(([file]) => file === portFile)).toBe(false)
  } finally {
    read.mockRestore()
    stat.mockRestore()
  }
})

it('forgets a completed snapshot when the port file changes', async () => {
  const { dir, portFile, server } = await start()
  expect((await load(portFile)).output).toContain('fileNum=7')
  server.close()
  expect(await prewarmedOutput(portFile, moduleKey, source)).toBeUndefined()
  await start({ distDir: dir, singleCss: true })
  expect((await load(portFile)).output).toBe('import "./devup-ui-7.css"')
})

it('does not use a previous session after a token rotation', async () => {
  const { dir, portFile, server } = await start()
  expect((await load(portFile)).output).toContain('fileNum=7')
  server.close()
  await start({ distDir: dir, singleCss: true })
  expect((await load(portFile)).output).toBe('import "./devup-ui-7.css"')
})

it('leaves development, source maps and incomplete sheets on the normal path', async () => {
  for (const options of [
    { watch: true },
    { sourceMap: true },
    { expectedBaseFiles: ['missing.tsx'] },
    { versionCss: true },
  ]) {
    const { url, headers, server } = await start(options)
    expect((await get(url, headers)).text).toBe('[]')
    server.close()
  }
})

it('bounds snapshots and omits unchanged modules and source maps', () => {
  const unchanged = { source, code: source, updatedBaseStyle: false }
  const rows = new Map([
    [moduleKey, unchanged],
    ['mapped', { ...unchanged, code: 'next', map: '{}' }],
  ])
  expect(workerSnapshot(rows, false)).toBe('[]')
  for (const large of [
    'a'.repeat(MAX_SNAPSHOT_BYTES + 1),
    '한'.repeat(MAX_SNAPSHOT_BYTES / 2),
  ]) {
    rows.set(moduleKey, { ...unchanged, code: large })
    expect(workerSnapshot(rows, false)).toBe('[]')
  }
})

it('rejects malformed, oversized, unavailable and stale snapshots', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'devup-prewarm-'))
  dirs.push(dir)
  const file = join(dir, 'worker.port')
  let mode = ''
  const fake = http.createServer((req, res) => {
    req.resume()
    if (mode === 'replaced')
      writeFileSync(file, formatPortFile(1, process.pid, 'a'.repeat(64)))
    if (mode === 'status') res.writeHead(404)
    if (mode === 'uncompressed') {
      // Even an otherwise valid reply must be dropped before concatenating
      // its chunks. JSON.parse alone would accept the space padding.
      res.write(
        JSON.stringify([
          [moduleKey, { hash: sourceHash(source), code: 'oversized' }],
        ]),
      )
      res.end(' '.repeat(MAX_SNAPSHOT_BYTES))
      return
    }
    if (mode === 'large') {
      res.writeHead(200, { 'content-encoding': 'gzip' })
      res.end(gzipSync('a'.repeat(MAX_SNAPSHOT_BYTES + 1)))
      return
    }
    if (mode === 'malformed') {
      res.end('!')
      return
    }
    const row = {
      hash: sourceHash(source),
      code: 'stale',
      dependencies: mode === 'invalid' ? [null] : undefined,
    }
    res.end(JSON.stringify([[moduleKey, row]]))
  })
  try {
    await new Promise<void>((done) => fake.listen(0, '127.0.0.1', done))
    const addr = fake.address()
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP port')
    for (const test of [
      'malformed',
      'large',
      'uncompressed',
      'status',
      'invalid',
      'replaced',
    ]) {
      mode = test
      resetInit()
      writeFileSync(
        file,
        formatPortFile(addr.port, process.pid, 'b'.repeat(64)),
      )
      expect(await prewarmedOutput(file, moduleKey, source)).toBeUndefined()
    }
  } finally {
    fake.closeAllConnections()
    fake.close()
  }
})
