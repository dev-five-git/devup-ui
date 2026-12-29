import * as fs from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

import * as wasm from '@devup-ui/wasm'
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'

import {
  coordinatorKey,
  type CoordinatorOptions,
  cssVersion,
  flushCoordinatorWrites,
  openCoordinatorCompiler,
  resetCoordinator,
  startCoordinator,
} from '../coordinator'
import { COORDINATOR_TOKEN_HEADER, parsePortFile } from '../coordinator-port'
import * as quietModule from '../quiet'
import { stampFile } from '../structure'

let codeExtractSpy: ReturnType<typeof spyOn>
let codeExtractWithoutSourceMapSpy: ReturnType<typeof spyOn>
let getCssSpy: ReturnType<typeof spyOn>
let exportSheetSpy: ReturnType<typeof spyOn>
let exportClassMapSpy: ReturnType<typeof spyOn>
let exportFileMapSpy: ReturnType<typeof spyOn>
let writeFileSpy: ReturnType<typeof spyOn>
let writeFileSyncSpy: ReturnType<typeof spyOn>
let renameSpy: ReturnType<typeof spyOn>
let renameSyncSpy: ReturnType<typeof spyOn>

const tmpDir = fs.mkdtempSync(join(tmpdir(), 'devup-ui-coordinator-'))

afterAll(() => fs.rmSync(tmpDir, { recursive: true, force: true }))

/** The file an atomic write of a temporary file replaces */
function finalPath(path: unknown): string {
  return String(path).replace(/\.\d+\.\d+\.tmp$/, '')
}

function makeOptions(
  overrides: Partial<CoordinatorOptions> = {},
): CoordinatorOptions {
  return {
    distDir: tmpDir,
    wasm,
    package: '@devup-ui/react',
    cssDir: join(tmpDir, 'css'),
    singleCss: false,
    sheetFile: join(tmpDir, 'sheet.json'),
    classMapFile: join(tmpDir, 'classMap.json'),
    fileMapFile: join(tmpDir, 'fileMap.json'),
    importAliases: {},
    coordinatorPortFile: join(tmpDir, 'coordinator.port'),
    canonicalMap: {},
    ...overrides,
  }
}

/** The token each coordinator wrote to its port file, by port. */
const tokens = new Map<number, string>()

function rememberToken(data: unknown): void {
  if (typeof data !== 'string') return
  const { port, token } = parsePortFile(data)
  if (token !== undefined) tokens.set(port, token)
}

/** A request as the loaders send it: with the token the port file names. */
function loaderHeaders(port: number, body?: string): Record<string, string> {
  return {
    [COORDINATOR_TOKEN_HEADER]: tokens.get(port) ?? '',
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  }
}

function httpRequest(
  port: number,
  method: string,
  path: string,
  body?: string,
  headers: Record<string, string> = loaderHeaders(port, body),
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf-8'),
          })
        })
      },
    )
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

beforeEach(() => {
  codeExtractSpy = spyOn(wasm, 'codeExtract')
  codeExtractWithoutSourceMapSpy = spyOn(wasm, 'codeExtractWithoutSourceMap')
  getCssSpy = spyOn(wasm, 'getCss')
  exportSheetSpy = spyOn(wasm, 'exportSheet')
  exportClassMapSpy = spyOn(wasm, 'exportClassMap')
  exportFileMapSpy = spyOn(wasm, 'exportFileMap')
  writeFileSpy = spyOn(fs, 'writeFile').mockImplementation(
    (_path: any, _data: any, _encOrCb: any, maybeCb?: any) => {
      const cb = typeof _encOrCb === 'function' ? _encOrCb : maybeCb
      if (cb) cb(null)
    },
  )
  writeFileSyncSpy = spyOn(fs, 'writeFileSync').mockImplementation(
    (_path: any, data: any) => rememberToken(data),
  )
  renameSpy = spyOn(fs, 'rename').mockImplementation(
    (_from: any, _to: any, cb: any) => cb(null),
  )
  renameSyncSpy = spyOn(fs, 'renameSync').mockReturnValue(undefined)
})

afterEach(async () => {
  await flushCoordinatorWrites()
  resetCoordinator()
  codeExtractSpy.mockRestore()
  codeExtractWithoutSourceMapSpy.mockRestore()
  getCssSpy.mockRestore()
  exportSheetSpy.mockRestore()
  exportClassMapSpy.mockRestore()
  exportFileMapSpy.mockRestore()
  writeFileSpy.mockRestore()
  writeFileSyncSpy.mockRestore()
  renameSpy.mockRestore()
  renameSyncSpy.mockRestore()
})

describe('coordinator', () => {
  it('writes the newest pending CSS and state synchronously on close', async () => {
    // `close` runs from `process.on('exit')`, where no asynchronous write
    // completes: every running and queued write lands before it returns.
    const held: (() => void)[] = []
    let holding = true
    writeFileSpy.mockImplementation(
      (_path: any, _data: any, _encOrCb: any, maybeCb?: any) => {
        const cb = typeof _encOrCb === 'function' ? _encOrCb : maybeCb
        if (holding) held.push(() => cb(null))
        else cb(null)
      },
    )
    let revision = 0
    codeExtractSpy.mockImplementation(() => {
      revision += 1
      return {
        code: 'transformed code',
        map: undefined,
        cssFile: 'devup-ui-1.css',
        updatedBaseStyle: true,
        dependencies: [],
        free: mock(),
        [Symbol.dispose]: mock(),
      }
    })
    getCssSpy.mockImplementation((fileNum: number | null) =>
      fileNum === null ? `base-css-${revision}` : `file-css-${revision}`,
    )
    exportSheetSpy.mockImplementation(() => `sheet-${revision}`)
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')
    const options = makeOptions()
    const coordinator = startCoordinator(options)
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const extract = (filename: string) =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename,
          code: 'const x = <Box bg="red" />',
          resourcePath: join(process.cwd(), filename),
        }),
      )
    const until = async (done: () => boolean) => {
      for (let tick = 0; tick < 200 && !done(); tick++)
        await new Promise((r) => setTimeout(r, 5))
    }

    // The first extraction's writes run; the second's queue behind them
    const first = extract('src/A.tsx')
    await until(() => held.length === 5)
    const second = extract('src/B.tsx')
    await until(() => codeExtractSpy.mock.calls.length === 2)
    writeFileSyncSpy.mockClear()

    coordinator.close()

    const written = new Map(
      writeFileSyncSpy.mock.calls.map(([path, content]) => [
        finalPath(path),
        content,
      ]),
    )
    holding = false
    for (const release of held.splice(0)) release()
    expect(written.get(join(options.cssDir, 'devup-ui.css'))).toStartWith(
      'base-css-2',
    )
    expect(written.get(join(options.cssDir, 'devup-ui-1.css'))).toBe(
      'file-css-2',
    )
    expect(written.get(options.sheetFile)).toBe('sheet-2')
    expect(written.get(options.classMapFile)).toBe('classmap-json')
    expect(written.get(options.fileMapFile)).toBe('filemap-json')

    await Promise.all([first, second])
    // Nothing is left to write on a second close
    writeFileSyncSpy.mockClear()
    coordinator.close()
    expect(writeFileSyncSpy).not.toHaveBeenCalled()
  })

  it('should start and respond to /health', async () => {
    const options = makeOptions()
    const coordinator = startCoordinator(options)

    // Wait for server to start and write port file
    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(port, 'GET', '/health')
    expect(res.status).toBe(200)
    expect(res.body).toBe('ok')

    coordinator.close()
  })

  it('should handle /extract endpoint', async () => {
    const extractOutput = {
      code: 'transformed code',
      map: '{"version":3}',
      cssFile: 'devup-ui-1.css',
      updatedBaseStyle: true,
      dependencies: ['src/tokens.ts'],
      free: mock(),
      [Symbol.dispose]: mock(),
    }
    codeExtractSpy.mockReturnValue(extractOutput)
    getCssSpy.mockImplementation(
      (fileNum: number | null, _importMainCss: boolean) => {
        if (fileNum === null) return 'base-css'
        return `file-css-${fileNum}`
      },
    )
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    const data = JSON.parse(res.body)
    expect(data.code).toBe('transformed code')
    expect(data.map).toBe('{"version":3}')
    expect(data.cssFile).toBe('devup-ui-1.css')
    expect(data.updatedBaseStyle).toBe(true)
    expect(data.dependencies).toEqual(['src/tokens.ts'])

    // Verify WASM was called
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)
    expect(extractOutput.free).toHaveBeenCalledTimes(1)

    // Verify files were written (base CSS + per-file CSS + sheet + classmap + filemap)
    expect(writeFileSpy).toHaveBeenCalledTimes(6)

    coordinator.close()
  })

  it('skips source-map generation when requested', async () => {
    const extractOutput = {
      code: 'transformed code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }
    codeExtractWithoutSourceMapSpy.mockReturnValue(extractOutput)
    const coordinator = startCoordinator(makeOptions({ sourceMap: false }))
    await new Promise((r) => setTimeout(r, 100))
    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]

    const res = await httpRequest(
      parseInt(portStr),
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    expect(codeExtractWithoutSourceMapSpy).toHaveBeenCalledTimes(1)
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(extractOutput.free).toHaveBeenCalledTimes(1)
    coordinator.close()
  })

  it('reuses byte-identical singleCss prewarm output', async () => {
    const source = 'const x = <Box bg="red" />'
    const options = makeOptions({
      singleCss: true,
      prewarmedOutputs: new Map([
        [
          'src/App.tsx',
          {
            code: 'transformed prewarm code',
            cssFile: 'devup-ui.css',
            map: '{"version":3}',
            source,
            updatedBaseStyle: true,
          },
        ],
      ]),
    })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)
    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: source,
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toMatchObject({
      code: 'transformed prewarm code',
      map: '{"version":3}',
      cssFile: 'devup-ui.css',
      updatedBaseStyle: true,
    })
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(writeFileSpy).not.toHaveBeenCalled()

    coordinator.close()
  })

  it('reuses and rewrites byte-identical per-file prewarm output', async () => {
    const source = 'const x = <Box bg="red" />'
    getCssSpy.mockReturnValue('prewarmed bucket css')
    const coordinator = startCoordinator(
      makeOptions({
        prewarmedFiles: ['src/App.tsx'],
        prewarmedOutputs: new Map([
          [
            'src/App.tsx',
            {
              code: 'import "./df/devup-ui-79.css";\nconst x = 1',
              cssFile: 'devup-ui-79.css',
              map: '{"version":3}',
              source,
              updatedBaseStyle: false,
            },
          ],
        ]),
      }),
    )

    await new Promise((resolve) => setTimeout(resolve, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: source,
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toMatchObject({
      code: 'import "./df/devup-ui.css?fileNum=79";\nconst x = 1',
      cssFile: 'devup-ui-79.css',
      map: '{"version":3}',
      updatedBaseStyle: false,
    })
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(writeFileSpy).not.toHaveBeenCalled()

    const css = await httpRequest(
      port,
      'GET',
      '/css?fileNum=79&importMainCss=true&waitForIdle=true',
    )
    expect(css).toEqual({ status: 200, body: 'prewarmed bucket css' })
    expect(getCssSpy).toHaveBeenCalledWith(79, true)

    coordinator.close()
  })

  it('profiles both base CSS serialization paths separately from writes', async () => {
    const originalProfile = process.env.DEVUP_UI_PROFILE
    const infoSpy = spyOn(console, 'info').mockImplementation(() => {})
    let coordinator: ReturnType<typeof startCoordinator> | undefined
    try {
      process.env.DEVUP_UI_PROFILE = '1'
      codeExtractSpy.mockReturnValue({
        code: 'transformed code',
        map: undefined,
        css: 'collected css',
        cssFile: 'devup-ui-1.css',
        updatedBaseStyle: false,
        free: mock(),
        [Symbol.dispose]: mock(),
      })
      getCssSpy.mockImplementation((fileNum: number | null) =>
        fileNum === null ? 'base-css' : `file-css-${fileNum}`,
      )
      exportSheetSpy.mockReturnValue('sheet-json')
      exportClassMapSpy.mockReturnValue('classmap-json')
      exportFileMapSpy.mockReturnValue('filemap-json')

      coordinator = startCoordinator(makeOptions())
      await new Promise((resolve) => setTimeout(resolve, 100))
      const port = parseInt(
        (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
      )

      const res = await httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename: 'src/profile.tsx',
          code: 'const profile = true',
          resourcePath: join(process.cwd(), 'src', 'profile.tsx'),
        }),
      )

      expect(res.status).toBe(200)
      const message = infoSpy.mock.calls
        .map(([value]) => value)
        .find(
          (value): value is string =>
            typeof value === 'string' &&
            value.startsWith(
              '[devup-ui:profile] {"phase":"coordinator.extract"',
            ),
        )
      if (message === undefined) throw new Error('missing extract profile')
      const profile = JSON.parse(
        message.slice('[devup-ui:profile] '.length),
      ) as Record<string, unknown>

      expect(profile).toMatchObject({
        cacheHit: false,
        classMapSnapshotBytes: Buffer.byteLength('classmap-json'),
        cssSnapshotBytes: expect.any(Number),
        fileMapSnapshotBytes: Buffer.byteLength('filemap-json'),
        phase: 'coordinator.extract',
        scheduledWrites: 3,
        sheetSnapshotBytes: Buffer.byteLength('sheet-json'),
        sourceBytes: Buffer.byteLength('const profile = true'),
      })
      expect(profile.classMapSnapshotMs).toBeTypeOf('number')
      expect(profile.cssSnapshotMs).toBeTypeOf('number')
      expect(profile.fileMapSnapshotMs).toBeTypeOf('number')
      expect(profile.sheetSnapshotMs).toBeTypeOf('number')

      codeExtractSpy.mockReturnValue({
        code: 'transformed base code',
        map: undefined,
        css: 'collected base css',
        cssFile: 'devup-ui-2.css',
        updatedBaseStyle: true,
        free: mock(),
        [Symbol.dispose]: mock(),
      })
      const baseRes = await httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename: 'src/profile-base.tsx',
          code: 'const profileBase = true',
          resourcePath: join(process.cwd(), 'src', 'profile-base.tsx'),
        }),
      )

      expect(baseRes.status).toBe(200)
      const baseMessage = infoSpy.mock.calls
        .map(([value]) => value)
        .find(
          (value): value is string =>
            typeof value === 'string' &&
            value.includes('"filename":"src/profile-base.tsx"'),
        )
      if (baseMessage === undefined) {
        throw new Error('missing base CSS extract profile')
      }
      const baseProfile = JSON.parse(
        baseMessage.slice('[devup-ui:profile] '.length),
      ) as Record<string, unknown>

      expect(baseProfile).toMatchObject({
        cacheHit: false,
        cssSnapshotBytes: expect.any(Number),
        filename: 'src/profile-base.tsx',
        phase: 'coordinator.extract',
        scheduledWrites: 3,
      })
      expect(baseProfile.cssSnapshotMs).toBeTypeOf('number')
    } finally {
      infoSpy.mockRestore()
      if (originalProfile === undefined) {
        delete process.env.DEVUP_UI_PROFILE
      } else {
        process.env.DEVUP_UI_PROFILE = originalProfile
      }
      coordinator?.close()
    }
  })

  it('should rewrite per-file CSS imports when singleCss=false', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'import "./../../df/devup-ui/devup-ui-79.css";\nimport "./../../df/devup-ui/devup-ui-3.css";\nconst x = 1;',
      map: '{"version":3}',
      cssFile: 'devup-ui-79.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('file-css')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions({ singleCss: false })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    const data = JSON.parse(res.body)
    // Verify imports were rewritten from devup-ui-N.css to devup-ui.css?fileNum=N
    expect(data.code).toContain('devup-ui.css?fileNum=79')
    expect(data.code).toContain('devup-ui.css?fileNum=3')
    expect(data.code).not.toContain('devup-ui-79.css')
    expect(data.code).not.toContain('devup-ui-3.css')

    coordinator.close()
  })

  it('should NOT rewrite CSS imports when singleCss=true', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'import "./../../df/devup-ui/devup-ui.css";\nconst x = 1;',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('all-styles')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions({ singleCss: true })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    const data = JSON.parse(res.body)
    // singleCss=true: no rewriting should happen, devup-ui.css stays as-is
    expect(data.code).toContain('devup-ui.css')
    expect(data.code).not.toContain('?fileNum=')

    coordinator.close()
  })

  it('should handle /extract in singleCss mode (cssFile is devup-ui.css)', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'single css code',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('all-styles')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    const options = makeOptions({ singleCss: true })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)
    const data = JSON.parse(res.body)
    expect(data.code).toBe('single css code')
    expect(data.cssFile).toBe('devup-ui.css')

    // Verify getCss was called with (null, true) for the CSS file write
    expect(getCssSpy).toHaveBeenCalledWith(null, true)

    // Verify files were written (CSS + sheet + classmap + filemap, no base style update)
    expect(writeFileSpy).toHaveBeenCalledTimes(5)

    coordinator.close()
  })

  it('should handle /extract when no CSS file produced', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'no style code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/plain.ts',
        code: 'const x = 1',
        resourcePath: join(process.cwd(), 'src', 'plain.ts'),
      }),
    )

    expect(res.status).toBe(200)
    const data = JSON.parse(res.body)
    expect(data.code).toBe('no style code')
    expect(data.cssFile).toBeUndefined()

    // No file writes expected (no CSS, no updatedBaseStyle)
    expect(writeFileSpy).not.toHaveBeenCalled()

    coordinator.close()
  })

  it('should handle /extract errors', async () => {
    codeExtractSpy.mockImplementation(() => {
      throw new Error('extraction failed')
    })

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/bad.tsx',
        code: 'invalid',
        resourcePath: join(process.cwd(), 'src', 'bad.tsx'),
      }),
    )

    expect(res.status).toBe(500)
    const data = JSON.parse(res.body)
    expect(data.error).toBe('extraction failed')

    coordinator.close()
  })

  it('should handle /css endpoint', async () => {
    getCssSpy.mockReturnValue('css-content')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'GET',
      '/css?fileNum=3&importMainCss=true',
    )

    expect(res.status).toBe(200)
    expect(res.body).toBe('css-content')
    expect(getCssSpy).toHaveBeenCalledWith(3, true)

    coordinator.close()
  })

  it('should handle /css endpoint without fileNum', async () => {
    getCssSpy.mockReturnValue('base-css')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(port, 'GET', '/css?importMainCss=false')

    expect(res.status).toBe(200)
    expect(res.body).toBe('base-css')
    expect(getCssSpy).toHaveBeenCalledWith(null, false)

    coordinator.close()
  })

  it('should handle /css with waitForIdle after extractions complete', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'code',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('complete-css')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    // Do an extraction first so totalExtractions > 0
    await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/A.tsx',
        code: 'code',
        resourcePath: join(process.cwd(), 'src', 'A.tsx'),
      }),
    )

    // Now request CSS with waitForIdle — should resolve after idle threshold
    const res = await httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )

    expect(res.status).toBe(200)
    expect(res.body).toBe('complete-css')

    coordinator.close()
  })

  it('should handle /css with waitForIdle timeout when no extractions happen', async () => {
    getCssSpy.mockReturnValue('timeout-css')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    // Mock Date.now to simulate time passing beyond MAX_WAIT_MS (60s).
    let callCount = 0
    const dateNowSpy = spyOn(Date, 'now').mockImplementation(() => {
      callCount++
      // First call is `const start = Date.now()` — return 0
      // Subsequent calls return past MAX_WAIT_MS threshold
      if (callCount <= 1) return 0
      return 61_000
    })

    try {
      // Request CSS with waitForIdle=true but no extractions ever happen
      // (totalExtractions === 0): the wait times out and refuses to answer
      // with CSS it cannot prove complete.
      const res = await httpRequest(
        port,
        'GET',
        '/css?importMainCss=false&waitForIdle=true',
      )

      expect(res.status).toBe(500)
      expect(res.body).toBe(
        '[devup-ui] coordinator: base CSS is incomplete (not complete after 60000ms); refusing to serve partial CSS.',
      )
      expect(getCssSpy).not.toHaveBeenCalled()
    } finally {
      dateNowSpy.mockRestore()
    }
    coordinator.close()
  })

  it('should return 404 for unknown routes', async () => {
    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(port, 'GET', '/unknown')

    expect(res.status).toBe(404)
    expect(res.body).toBe('Not Found')

    coordinator.close()
  })

  it('should write port file on startup', async () => {
    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    expect(writeFileSyncSpy).toHaveBeenCalledWith(
      options.coordinatorPortFile,
      expect.any(String),
      { encoding: 'utf-8', mode: 0o600 },
    )

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)
    expect(port).toBeGreaterThan(0)

    coordinator.close()
  })

  it('should close cleanly', async () => {
    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    coordinator.close()

    // Server should be closed - double close should be safe
    coordinator.close()
  })

  it('replaces an existing coordinator without retaining its server', async () => {
    const options = makeOptions()
    const first = startCoordinator(options)
    await new Promise((resolve) => setTimeout(resolve, 100))
    const firstPort = parseInt(
      (writeFileSyncSpy.mock.calls.at(-1) as [string, string])[1],
    )

    const second = startCoordinator(options)
    await new Promise((resolve) => setTimeout(resolve, 100))
    const secondPort = parseInt(
      (writeFileSyncSpy.mock.calls.at(-1) as [string, string])[1],
    )

    let firstClosed = false
    try {
      await httpRequest(firstPort, 'GET', '/health')
    } catch {
      firstClosed = true
    }
    expect(firstClosed).toBe(true)

    // Closing the superseded handle must not close the replacement server.
    first.close()
    const res = await httpRequest(secondPort, 'GET', '/health')
    expect(res).toEqual({ status: 200, body: 'ok' })

    second.close()
  })

  it('keeps the coordinators of different apps running side by side', async () => {
    // Given: two apps in one process, each with its own distDir and port file.
    const app = (name: string) =>
      makeOptions({
        distDir: join(tmpDir, name),
        coordinatorPortFile: join(tmpDir, name, 'coordinator.port'),
      })
    const portOf = (options: CoordinatorOptions) =>
      parseInt(
        (
          writeFileSyncSpy.mock.calls.findLast(
            ([path]) => path === options.coordinatorPortFile,
          ) as [string, string]
        )[1],
      )
    const one = app('one')
    const two = app('two')

    // When: the second app starts its coordinator after the first.
    const first = startCoordinator(one)
    const second = startCoordinator(two)
    await new Promise((resolve) => setTimeout(resolve, 100))

    // Then: both answer, and closing one leaves the other running.
    expect(await httpRequest(portOf(one), 'GET', '/health')).toEqual({
      status: 200,
      body: 'ok',
    })
    first.close()
    expect(await httpRequest(portOf(two), 'GET', '/health')).toEqual({
      status: 200,
      body: 'ok',
    })
    second.close()
  })

  it('keeps one engine session per app until its last coordinator closes', () => {
    // Given: one app's engine, read through two spellings of its distDir.
    const distDir = join(tmpDir, 'app')
    const engine = openCoordinatorCompiler(distDir, wasm)
    expect(openCoordinatorCompiler(join(distDir, 'x', '..'), wasm)).toBe(engine)
    expect(coordinatorKey(join(distDir, 'x', '..'))).toBe(
      coordinatorKey(distDir),
    )
    const other = openCoordinatorCompiler(join(tmpDir, 'other'), wasm)
    expect(other).not.toBe(engine)
    engine.setPrefix('app-')
    expect(other.exportSheet()).not.toContain('app-')

    // When: a config re-evaluation starts a second coordinator for the app.
    const options = makeOptions({ distDir, wasm: engine })
    const first = startCoordinator(options)
    const second = startCoordinator(options)
    first.close()
    first.close()

    // Then: the session outlives the superseded coordinator, even closed twice.
    expect(engine.getCss(null, false)).toBeString()
    second.close()
    expect(() => engine.getCss(null, false)).toThrow('does not exist')
    expect(openCoordinatorCompiler(distDir, wasm)).not.toBe(engine)
  })

  it('opens a new session when an app moves to another engine', () => {
    // Given: an app whose session lives in the WASM engine.
    const distDir = join(tmpDir, 'moving')
    const before = openCoordinatorCompiler(distDir, wasm)

    // When: a re-evaluation hands over another engine namespace.
    const after = openCoordinatorCompiler(distDir, new Proxy(wasm, {}))

    // Then: the first session is dropped and a new one is used.
    expect(after).not.toBe(before)
    expect(() => before.getCss(null, false)).toThrow('does not exist')
    expect(after.getCss(null, false)).toBeString()
  })

  it('should touch devup-ui.css to invalidate Turbopack cache when singleCss=false and new CSS collected', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'import "./../../df/devup-ui/devup-ui-5.css";\nconst x = 1;',
      map: undefined,
      cssFile: 'devup-ui-5.css',
      updatedBaseStyle: false,
      css: '.a{color:yellow}',
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockImplementation(
      (fileNum: number | null, _importMainCss: boolean) => {
        if (fileNum === null) return 'base-css'
        return `file-css-${fileNum}`
      },
    )
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions({ singleCss: false })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box color="yellow" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)

    // 5 writes: per-file CSS + sheet + classmap + filemap + devup-ui.css invalidation
    expect(writeFileSpy).toHaveBeenCalledTimes(6)

    // Verify devup-ui.css was written to trigger Turbopack invalidation
    const devupUiCssWrite = writeFileSpy.mock.calls.find(
      (call: unknown[]) =>
        typeof call[0] === 'string' && call[0].endsWith('devup-ui.css'),
    )
    expect(devupUiCssWrite).toBeTruthy()
    // Content should include base CSS + timestamp nonce
    const content = devupUiCssWrite![1] as string
    expect(content).toContain('base-css')
    expect(content).toMatch(/\/\* \d+ \*\//)

    coordinator.close()
  })

  it('should NOT touch devup-ui.css when singleCss=false but no new CSS collected', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'const x = 1;',
      map: undefined,
      cssFile: 'devup-ui-5.css',
      updatedBaseStyle: false,
      css: undefined, // no new CSS collected
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('file-css')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions({ singleCss: false })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = 1',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    // 4 writes: per-file CSS + sheet + classmap + filemap (NO devup-ui.css touch)
    expect(writeFileSpy).toHaveBeenCalledTimes(5)

    // Verify NO devup-ui.css write
    const devupUiCssWrite = writeFileSpy.mock.calls.find(
      (call: unknown[]) =>
        typeof call[0] === 'string' && call[0].endsWith('devup-ui.css'),
    )
    expect(devupUiCssWrite).toBeUndefined()

    coordinator.close()
  })

  it('should NOT touch devup-ui.css for singleCss=true (not needed)', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'const x = 1;',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: false,
      css: '.a{color:yellow}',
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('all-styles')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')

    const options = makeOptions({ singleCss: true })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box color="yellow" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    // 4 writes: CSS file (devup-ui.css via cssFile) + sheet + classmap + filemap
    // NO additional devup-ui.css invalidation write (singleCss=true doesn't need it)
    expect(writeFileSpy).toHaveBeenCalledTimes(5)

    coordinator.close()
  })

  it('should be reset via resetCoordinator while server is active', async () => {
    const options = makeOptions()
    startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    // resetCoordinator should close the active server
    resetCoordinator()

    // Calling again should be safe (server is already null)
    resetCoordinator()
  })

  it('should coalesce duplicate writes to the same path within one /extract handler', async () => {
    // When a single /extract invocation triggers multiple writes to the same
    // path (singleCss + updatedBaseStyle=true → both the base-CSS write and
    // the cssFile write target `devup-ui.css`), the second write must be
    // collapsed by the latest-wins serializer: the first chained run sees the
    // *latest* content and writes it once, the second chained run finds
    // `latestContent` already consumed and resolves as a no-op.
    codeExtractSpy.mockReturnValue({
      code: 'single css code',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: true,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('all-styles')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    const options = makeOptions({ singleCss: true })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    expect(res.status).toBe(200)

    // Both safeWrite calls target `devup-ui.css`. Coalescing means exactly
    // one physical writeFile call is made for that path; the sheet/classMap/
    // fileMap writes (3 more) all go to distinct paths.
    const devupUiCssWrites = writeFileSpy.mock.calls.filter((call) =>
      String(call[0]).endsWith('devup-ui.css'),
    )
    expect(devupUiCssWrites.length).toBe(1)

    coordinator.close()
  })

  it('should expose flushCoordinatorWrites to drain queued writes', async () => {
    // The exported helper must return a settled promise even when no writes
    // are pending (idle coordinator), so build orchestration can safely await
    // it without risk of hanging.
    await expect(flushCoordinatorWrites()).resolves.toBeUndefined()

    // After triggering a real /extract, awaiting the helper must wait for all
    // queued writes (chained per path) to settle. We assert the spy has been
    // invoked by the time the helper resolves.
    codeExtractSpy.mockReturnValue({
      code: 'code',
      map: undefined,
      cssFile: 'devup-ui-7.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('per-file-css')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )

    await expect(flushCoordinatorWrites()).resolves.toBeUndefined()
    expect(writeFileSpy.mock.calls.length).toBeGreaterThan(0)

    coordinator.close()
  })

  it('should continue chained writes after a previous write fails (chain error recovery)', async () => {
    // The serializer must not let one failed write poison every subsequent
    // write for that path. We force the first writeFile to fail, then verify
    // the second extraction's writes still happen for that same path.
    codeExtractSpy.mockReturnValue({
      code: 'code',
      map: undefined,
      cssFile: 'devup-ui.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('css-content')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    // Re-install writeFile spy with controlled failure: any write to the
    // devup-ui.css path errors out on the *first* invocation only.
    writeFileSpy.mockRestore()
    let devupCssCallCount = 0
    writeFileSpy = spyOn(fs, 'writeFile').mockImplementation(
      (_path: any, _data: any, _encOrCb: any, maybeCb?: any) => {
        const cb = typeof _encOrCb === 'function' ? _encOrCb : maybeCb
        if (cb) {
          if (String(_path).endsWith('devup-ui.css')) {
            devupCssCallCount++
            if (devupCssCallCount === 1) {
              cb(new Error('simulated disk error'))
              return
            }
          }
          cb(null)
        }
      },
    )

    const options = makeOptions({ singleCss: true })
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    // First /extract: triggers a write to devup-ui.css that we make fail.
    // The coordinator will respond with 500 (await Promise.all([..., failingWrite])
    // rejects), but the chain itself must NOT be poisoned.
    const firstRes = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/A.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'A.tsx'),
      }),
    )
    expect(firstRes.status).toBe(500)

    // Second /extract for the same path must SUCCEED — the `.catch(() => {})`
    // chain-survival branch is what makes this work.
    const secondRes = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/B.tsx',
        code: 'const y = <Box bg="blue" />',
        resourcePath: join(process.cwd(), 'src', 'B.tsx'),
      }),
    )
    expect(secondRes.status).toBe(200)

    // We must have observed at least 2 attempts on the devup-ui.css path:
    // the first (failed) and the second (succeeded).
    expect(devupCssCallCount).toBeGreaterThanOrEqual(2)

    coordinator.close()
  })

  it('should release the pending-extract slot when readBody throws before promotion', async () => {
    // If JSON.parse on the request body throws, the handler must still tear
    // down its `pendingExtractStarts` reservation (rather than the active
    // counter) so waitForIdle is not left waiting forever for a phantom
    // extraction. We verify by sending a malformed body, then proving the
    // coordinator still processes a follow-up extraction normally.
    codeExtractSpy.mockReturnValue({
      code: 'code',
      map: undefined,
      cssFile: 'devup-ui-1.css',
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('per-file-css')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')

    const options = makeOptions()
    const coordinator = startCoordinator(options)

    await new Promise((r) => setTimeout(r, 100))

    const portStr = (writeFileSyncSpy.mock.calls[0] as [string, string])[1]
    const port = parseInt(portStr)

    // Send an invalid body so JSON.parse throws BEFORE activeExtractions is
    // incremented. The handler must still respond 500 cleanly.
    const badRes = await httpRequest(port, 'POST', '/extract', 'not-json')
    expect(badRes.status).toBe(500)
    const errorPayload = JSON.parse(badRes.body) as { error: string }
    expect(typeof errorPayload.error).toBe('string')

    // A subsequent well-formed extraction must succeed. If the pending-slot
    // bookkeeping was wrong (decrementing activeExtractions instead of
    // pendingExtractStarts in finally), internal counters would drift negative
    // — that would not crash this request but is asserted by the next test
    // case via waitForIdle behaviour.
    const goodRes = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/App.tsx',
        code: 'const x = <Box bg="red" />',
        resourcePath: join(process.cwd(), 'src', 'App.tsx'),
      }),
    )
    expect(goodRes.status).toBe(200)
    const okPayload = JSON.parse(goodRes.body) as { code: string }
    expect(okPayload.code).toBe('code')

    coordinator.close()
  })
})

describe('coordinator request checks', () => {
  const extracted = () => ({
    code: 'transformed code',
    map: undefined,
    cssFile: 'devup-ui-1.css',
    updatedBaseStyle: true,
    dependencies: [],
    free: mock(),
    [Symbol.dispose]: mock(),
  })
  const source = JSON.stringify({
    filename: 'src/App.tsx',
    code: 'const x = <Box bg="red" />',
    resourcePath: join(process.cwd(), 'src', 'App.tsx'),
  })
  const portWrite = (portFile: string) =>
    writeFileSyncSpy.mock.calls.findLast(([path]) => path === portFile) as [
      string,
      string,
      { encoding: string; mode: number },
    ]

  async function start(): Promise<{
    port: number
    token: string
    close: () => void
  }> {
    codeExtractSpy.mockImplementation(extracted)
    getCssSpy.mockReturnValue('css')
    exportSheetSpy.mockReturnValue('sheet-json')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')
    const options = makeOptions()
    const coordinator = startCoordinator(options)
    await new Promise((r) => setTimeout(r, 100))
    const { port, token } = parsePortFile(
      portWrite(options.coordinatorPortFile)[1],
    )
    return { port, token: token!, close: coordinator.close }
  }

  it('writes a fresh random token next to the port, readable by its owner only', async () => {
    const first = await start()
    const [, text, writeOptions] = portWrite(makeOptions().coordinatorPortFile)
    expect(text).toBe(`${first.port}\n${process.pid}\n${first.token}`)
    expect(first.token).toMatch(/^[0-9a-f]{64}$/)
    expect(writeOptions).toEqual({ encoding: 'utf-8', mode: 0o600 })
    first.close()

    const second = await start()
    expect(second.token).not.toBe(first.token)
    second.close()
  })

  it('answers the loaders, by 127.0.0.1 or localhost, with any JSON charset', async () => {
    const { port, token, close } = await start()
    const headers = { [COORDINATOR_TOKEN_HEADER]: token }
    expect(
      await httpRequest(port, 'GET', '/health', undefined, headers),
    ).toEqual({ status: 200, body: 'ok' })
    expect(
      await httpRequest(port, 'GET', '/css', undefined, {
        ...headers,
        Host: `LOCALHOST:${port}`,
      }),
    ).toEqual({ status: 200, body: 'css' })
    const res = await httpRequest(port, 'POST', '/extract', source, {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8',
    })
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body).code).toBe('transformed code')
    close()
  })

  it.each([
    ['without a token', () => ({})],
    [
      'with a wrong token',
      () => ({ [COORDINATOR_TOKEN_HEADER]: 'f'.repeat(64) }),
    ],
    [
      'with a token of another length',
      () => ({ [COORDINATOR_TOKEN_HEADER]: 'f' }),
    ],
  ] as const)('refuses every endpoint %s', async (_, headers) => {
    const { port, close } = await start()
    for (const [method, path, body] of [
      ['GET', '/health', undefined],
      ['GET', '/css?importMainCss=true', undefined],
      ['POST', '/extract', source],
      ['OPTIONS', '/extract', undefined],
    ] as const) {
      const res = await httpRequest(port, method, path, body, {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers(),
      })
      expect(res).toEqual({
        status: 403,
        body: 'Forbidden: missing or wrong coordinator token',
      })
    }
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(getCssSpy).not.toHaveBeenCalled()
    close()
  })

  it.each([
    [
      'a request from a web page',
      { Origin: 'http://example.com' },
      'cross-origin request',
    ],
    ['a request from a local page', { Origin: 'null' }, 'cross-origin request'],
    [
      'a name resolved to this machine',
      { Host: 'attacker.example' },
      'unexpected Host header',
    ],
    ['another port in Host', { Host: '127.0.0.1:1' }, 'unexpected Host header'],
    [
      'a text/plain body',
      { 'Content-Type': 'text/plain' },
      'request body is not application/json',
    ],
    [
      'a form body',
      { 'Content-Type': 'application/x-www-form-urlencoded' },
      'request body is not application/json',
    ],
    [
      'a JSON-like content type',
      { 'Content-Type': 'application/jsonx' },
      'request body is not application/json',
    ],
  ] as const)('refuses %s even with the token', async (_, extra, reason) => {
    const { port, token, close } = await start()
    const res = await httpRequest(port, 'POST', '/extract', source, {
      [COORDINATOR_TOKEN_HEADER]: token,
      'Content-Type': 'application/json',
      ...extra,
    })
    expect(res).toEqual({ status: 403, body: `Forbidden: ${reason}` })
    expect(codeExtractSpy).not.toHaveBeenCalled()
    close()
  })

  it('refuses a POST without a content type', async () => {
    const { port, token, close } = await start()
    const res = await httpRequest(port, 'POST', '/extract', source, {
      [COORDINATOR_TOKEN_HEADER]: token,
    })
    expect(res).toEqual({
      status: 403,
      body: 'Forbidden: request body is not application/json',
    })
    close()
  })

  it('writes nothing for a page that posts styles without a preflight', async () => {
    // What a browser sends for a no-cors `fetch` with a string body.
    const { port, close } = await start()
    writeFileSyncSpy.mockClear()
    writeFileSpy.mockClear()
    const res = await httpRequest(port, 'POST', '/extract', source, {
      Origin: 'http://example.com',
      'Content-Type': 'text/plain;charset=UTF-8',
    })
    expect(res.status).toBe(403)
    await flushCoordinatorWrites()
    expect(codeExtractSpy).not.toHaveBeenCalled()
    expect(writeFileSpy).not.toHaveBeenCalled()
    expect(writeFileSyncSpy).not.toHaveBeenCalled()
    close()
  })

  it('does not run a pending setup for a refused request', async () => {
    const setup = mock(makeOptions)
    const whenQuietSpy = spyOn(quietModule, 'whenQuiet').mockReturnValue(
      () => {},
    )
    try {
      const portFile = join(tmpDir, 'coordinator.port')
      const coordinator = startCoordinator({
        distDir: tmpDir,
        coordinatorPortFile: portFile,
        setup,
        whenQuiet: true,
      })
      await new Promise((r) => setTimeout(r, 100))
      const { port } = parsePortFile(portWrite(portFile)[1])
      const res = await httpRequest(port, 'GET', '/health', undefined, {})
      expect(res.status).toBe(403)
      expect(setup).not.toHaveBeenCalled()
      expect(await httpRequest(port, 'GET', '/health')).toEqual({
        status: 200,
        body: 'ok',
      })
      expect(setup).toHaveBeenCalledTimes(1)
      coordinator.close()
    } finally {
      whenQuietSpy.mockRestore()
    }
  })
})

describe('coordinator with a pending setup', () => {
  const portFile = join(tmpDir, 'coordinator.port')
  /** The port the coordinator wrote, once it has. */
  const writtenPort = (): number | undefined => {
    const call = writeFileSyncSpy.mock.calls.find(
      ([path]) => String(path) === portFile,
    ) as [string, string] | undefined
    return call && parseInt(call[1])
  }
  const portWritten = async (): Promise<number> => {
    for (;;) {
      const port = writtenPort()
      if (port !== undefined) return port
      await new Promise((r) => setTimeout(r, 5))
    }
  }

  it('listens and runs the setup only after its caller returns, port first', async () => {
    const events: string[] = []
    const setup = mock(() => {
      events.push(writtenPort() === undefined ? 'setup' : 'setup after port')
      return makeOptions()
    })
    const coordinator = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup,
    })
    expect(setup).not.toHaveBeenCalled()
    expect(writtenPort()).toBeUndefined()

    await coordinator.ready
    expect(events).toEqual(['setup after port'])
    const res = await httpRequest(await portWritten(), 'GET', '/health')
    expect(res).toEqual({ status: 200, body: 'ok' })
    coordinator.close()
  })

  it.each([
    ['fulfils', Promise.resolve.bind(Promise)],
    ['rejects', Promise.reject.bind(Promise)],
  ] as const)(
    'runs the setup only once what it reads is prepared, whether it %s',
    async (_, settle) => {
      let prepare: (value: unknown) => void = () => {}
      const prepared = new Promise((resolve) => {
        prepare = resolve
      }).then(settle)
      const setup = mock(makeOptions)
      const coordinator = startCoordinator({
        distDir: tmpDir,
        coordinatorPortFile: portFile,
        setup,
        prepared,
      })
      // Listening does not wait for it
      await portWritten()
      await new Promise((r) => setImmediate(r))
      expect(setup).not.toHaveBeenCalled()

      prepare('read')
      await coordinator.ready
      expect(setup).toHaveBeenCalledTimes(1)
      coordinator.close()
    },
  )

  it('runs the setup once the loop goes quiet, when asked to', async () => {
    let quiet = () => {}
    const whenQuietSpy = spyOn(quietModule, 'whenQuiet').mockImplementation(
      (run) => {
        quiet = run
        return () => {}
      },
    )
    const setup = mock(makeOptions)
    try {
      const coordinator = startCoordinator({
        distDir: tmpDir,
        coordinatorPortFile: portFile,
        setup,
        whenQuiet: true,
      })
      await portWritten()
      await new Promise((r) => setImmediate(r))
      expect(setup).not.toHaveBeenCalled()

      quiet()
      await coordinator.ready
      expect(setup).toHaveBeenCalledTimes(1)
      // A request does not run it again
      const res = await httpRequest(await portWritten(), 'GET', '/health')
      expect(res).toEqual({ status: 200, body: 'ok' })
      expect(setup).toHaveBeenCalledTimes(1)
      coordinator.close()
    } finally {
      whenQuietSpy.mockRestore()
    }
  })

  it('runs the setup at the first request when the loop is not quiet yet', async () => {
    const stopWaiting = mock()
    const whenQuietSpy = spyOn(quietModule, 'whenQuiet').mockReturnValue(
      stopWaiting,
    )
    const setup = mock(makeOptions)
    try {
      const coordinator = startCoordinator({
        distDir: tmpDir,
        coordinatorPortFile: portFile,
        setup,
        whenQuiet: true,
      })
      const port = await portWritten()
      expect(setup).not.toHaveBeenCalled()

      const res = await httpRequest(port, 'GET', '/health')
      expect(res).toEqual({ status: 200, body: 'ok' })
      expect(setup).toHaveBeenCalledTimes(1)
      expect(stopWaiting).toHaveBeenCalledTimes(1)
      coordinator.close()
    } finally {
      whenQuietSpy.mockRestore()
    }
  })

  it('runs the setup at the first request before what it reads is prepared', async () => {
    let prepare: (value: unknown) => void = () => {}
    const prepared = new Promise((resolve) => {
      prepare = resolve
    })
    const setup = mock(makeOptions)
    const coordinator = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup,
      prepared,
    })
    const res = await httpRequest(await portWritten(), 'GET', '/health')
    expect(res).toEqual({ status: 200, body: 'ok' })
    expect(setup).toHaveBeenCalledTimes(1)

    // Once prepared, it does not run again
    prepare('read')
    await prepared
    await new Promise((r) => setImmediate(r))
    expect(setup).toHaveBeenCalledTimes(1)
    coordinator.close()
  })

  it('serves what the setup built', async () => {
    getCssSpy.mockReturnValue('.a{color:red}')
    const coordinator = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup: makeOptions,
    })
    const css = await httpRequest(
      await portWritten(),
      'GET',
      '/css?importMainCss=false',
    )
    expect(css).toEqual({ status: 200, body: '.a{color:red}' })
    coordinator.close()
  })

  it.each([
    [new Error('theme boom'), 'theme boom'],
    ['plain boom', 'plain boom'],
  ])(
    'answers every request with the error the setup threw (%p)',
    async (thrown, message) => {
      const coordinator = startCoordinator({
        distDir: tmpDir,
        coordinatorPortFile: portFile,
        setup: () => {
          throw thrown
        },
      })
      await expect(coordinator.ready).rejects.toBe(thrown)
      const port = await portWritten()

      const extract = await httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({ filename: 'a.tsx', code: '', resourcePath: 'a.tsx' }),
      )
      expect(extract).toEqual({
        status: 500,
        body: JSON.stringify({ error: message }),
      })
      expect(await httpRequest(port, 'GET', '/css')).toEqual({
        status: 500,
        body: message,
      })
      expect(codeExtractSpy).not.toHaveBeenCalled()
      coordinator.close()
    },
  )

  it('never listens once closed or replaced before it would', async () => {
    const closed = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup: makeOptions,
    })
    closed.close()
    const replaced = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup: makeOptions,
    })
    const current = startCoordinator({
      distDir: tmpDir,
      coordinatorPortFile: portFile,
      setup: makeOptions,
    })
    await Promise.all([closed.ready, replaced.ready, current.ready])
    // Only the current coordinator wrote a port file.
    expect(
      writeFileSyncSpy.mock.calls.filter(([path]) => String(path) === portFile),
    ).toHaveLength(1)
    replaced.close()
    current.close()
  })
})

describe('coordinator per-bucket completion', () => {
  function extractResult(cssFile: string) {
    return {
      code: 'code',
      map: undefined,
      cssFile,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }
  }

  async function startAndGetPort(options: CoordinatorOptions) {
    const coordinator = startCoordinator(options)
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    return { coordinator, port }
  }

  function extract(port: number, filename: string) {
    return httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename,
        code: 'c',
        resourcePath: join(process.cwd(), filename),
      }),
    )
  }

  // T0: idleThresholdMs option is honored by the base-css idle wait.
  it('honors idleThresholdMs for the base-css idle wait (fast when small)', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({ idleThresholdMs: 50 }),
    )
    await extract(port, 'src/A.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(200)
    // 50ms threshold -> resolves fast; the previous hardcoded 2500ms idle
    // would push elapsed past 1500ms.
    expect(elapsed).toBeLessThan(1500)

    coordinator.close()
  })

  // T1: a collapsed bucket's CSS is not served until ALL its members are
  // extracted (the race that flaked landing e2e on slow CI).
  it('waits for all bucket members before serving a collapsed chunk', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui-1.css'))
    getCssSpy.mockReturnValue('bucket-css')
    // m1, m2 collapse into bucket.tsx; g is @global (must NOT be awaited).
    const canonicalMap = {
      'src/m1.tsx': 'src/bucket.tsx',
      'src/m2.tsx': 'src/bucket.tsx',
      'src/g.tsx': '@global',
    }
    const { coordinator, port } = await startAndGetPort(
      makeOptions({ canonicalMap, idleThresholdMs: 100 }),
    )
    // Extract ONLY the bucket root; m1, m2 still pending.
    await extract(port, 'src/bucket.tsx')
    getCssSpy.mockClear()

    // Request the bucket chunk; it must NOT resolve while m1/m2 are missing,
    // even though the (small) idle threshold has elapsed.
    let resolved = false
    const cssPromise = httpRequest(
      port,
      'GET',
      '/css?fileNum=1&importMainCss=true&waitForIdle=true',
    ).then((r) => {
      resolved = true
      return r
    })
    await new Promise((r) => setTimeout(r, 300))
    expect(resolved).toBe(false)
    expect(getCssSpy).not.toHaveBeenCalled()

    // Extract the remaining members -> the bucket is now complete.
    await extract(port, 'src/m1.tsx')
    await extract(port, 'src/m2.tsx')
    const res = await cssPromise
    expect(res.status).toBe(200)
    expect(getCssSpy).toHaveBeenCalledWith(1, true)

    coordinator.close()
  })

  // T2: a non-collapsed (singleton) bucket serves as soon as its own file is
  // extracted, without waiting out the idle threshold.
  it('serves a singleton bucket promptly without an idle wait', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui-1.css'))
    getCssSpy.mockReturnValue('css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({ canonicalMap: {}, idleThresholdMs: 2000 }),
    )
    await extract(port, 'src/f.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?fileNum=1&importMainCss=true&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(200)
    // Members = {f} (already extracted) -> immediate; the 2000ms idle threshold
    // would otherwise dominate on the old idle-only path.
    expect(elapsed).toBeLessThan(1000)
    expect(getCssSpy).toHaveBeenCalledWith(1, true)

    coordinator.close()
  })

  // T3: a bucket member that never arrives -> the per-bucket wait gives up
  // after maxWaitMs with an error naming the member, instead of hanging the
  // build or serving the chunk without that member's rules.
  it('fails the request instead of serving partial CSS when a bucket member never extracts', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui-1.css'))
    getCssSpy.mockReturnValue('partial-css')
    // m1 is a member of the bucket but is never POSTed to /extract.
    const canonicalMap = { 'src/m1.tsx': 'src/bucket.tsx' }
    const { coordinator, port } = await startAndGetPort(
      makeOptions({ canonicalMap, idleThresholdMs: 100, maxWaitMs: 150 }),
    )
    // Extract only the bucket root; src/m1.tsx stays missing forever.
    await extract(port, 'src/bucket.tsx')
    getCssSpy.mockClear()

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?fileNum=1&importMainCss=true&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    // Resolves via the hard timeout rather than hanging, and says why.
    expect(res.status).toBe(500)
    expect(res.body).toBe(
      '[devup-ui] coordinator: bucket "src/bucket.tsx" is incomplete (not complete after 150ms); refusing to serve partial CSS. Files not extracted: src/m1.tsx.',
    )
    expect(elapsed).toBeGreaterThanOrEqual(150)
    expect(getCssSpy).not.toHaveBeenCalled()

    coordinator.close()
  })

  // T4: base css resolves DETERMINISTICALLY once every route-reachable runtime
  // file (expectedBaseFiles) is extracted — NOT after an idle gap. Proven by a
  // large idleThresholdMs that would dominate if the idle path were taken.
  it('serves base css as soon as all expectedBaseFiles are extracted (no idle wait)', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        expectedBaseFiles: ['src/a.tsx', 'src/b.tsx'],
        idleThresholdMs: 5000,
      }),
    )
    await extract(port, 'src/a.tsx')
    await extract(port, 'src/b.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(200)
    expect(res.body).toBe('base-css')
    // Both expected files extracted -> immediate; the 5000ms idle threshold is
    // never consulted on the deterministic path.
    expect(elapsed).toBeLessThan(1000)

    coordinator.close()
  })

  it('serves complete production CSS from the prewarmed sheet before late loaders run', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui-1.css'))
    getCssSpy.mockReturnValue('prewarmed-css')
    const canonicalMap = { 'src/late.tsx': 'src/page.tsx' }
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        canonicalMap,
        expectedBaseFiles: ['src/page.tsx', 'src/late.tsx'],
        prewarmedFiles: ['src/page.tsx', 'src/late.tsx'],
        quietMs: 5000,
      }),
    )

    // The first loader POST establishes the file-number -> bucket mapping.
    // The late member has not POSTed, but its atoms already exist because the
    // plugin synchronously prewarmed it before starting the coordinator.
    await extract(port, 'src/page.tsx')
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)

    const t0 = Date.now()
    const [bucketCss, baseCss] = await Promise.all([
      httpRequest(
        port,
        'GET',
        '/css?fileNum=1&importMainCss=true&waitForIdle=true',
      ),
      httpRequest(port, 'GET', '/css?waitForIdle=true'),
    ])
    const elapsed = Date.now() - t0

    expect(bucketCss.body).toBe('prewarmed-css')
    expect(baseCss.body).toBe('prewarmed-css')
    expect(elapsed).toBeLessThan(1000)
    // If the prewarmed files did not seed completion, both requests would wait
    // for src/late.tsx (or the five-second quiet fallback).
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)

    coordinator.close()
  })

  it('serves a prewarmed bucket before the MDX loaders can run', async () => {
    getCssSpy.mockReturnValue('prewarmed-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        canonicalMap: {
          'src/child.tsx': 'src/page.tsx',
          'src/docs.mdx': 'src/other.tsx',
        },
        expectedBaseFiles: ['src/page.tsx', 'src/child.tsx', 'src/docs.mdx'],
        prewarmedFiles: ['src/page.tsx', 'src/child.tsx', 'src/other.tsx'],
        prewarmedOutputs: new Map([
          [
            'src/child.tsx',
            {
              code: 'import "./devup-ui-17.css"',
              cssFile: 'devup-ui-17.css',
              source: 'const button = <Box />',
              updatedBaseStyle: false,
            },
          ],
          ['src/page.tsx', { code: '', source: '', updatedBaseStyle: false }],
          [
            'src/other.tsx',
            {
              code: 'import "./devup-ui-18.css"',
              cssFile: 'devup-ui-18.css',
              source: 'const other = <Text />',
              updatedBaseStyle: false,
            },
          ],
        ]),
        maxWaitMs: 200,
      }),
    )
    try {
      const [bucket, base, incomplete] = await Promise.all([
        httpRequest(port, 'GET', '/css?fileNum=17&waitForIdle=true'),
        httpRequest(port, 'GET', '/css?waitForIdle=true'),
        httpRequest(port, 'GET', '/css?fileNum=18&waitForIdle=true'),
      ])
      expect(bucket.status).toBe(200)
      expect(bucket.body).toBe('prewarmed-css')
      expect(base.status).toBe(500)
      expect(base.body).toContain('src/docs.mdx')
      expect(incomplete.status).toBe(500)
      expect(incomplete.body).toContain('bucket "src/other.tsx"')
      expect(incomplete.body).toContain('src/docs.mdx')
      expect(codeExtractSpy).not.toHaveBeenCalled()
    } finally {
      coordinator.close()
    }
  })

  it('serves prewarmed singleCss before any source loader runs', async () => {
    getCssSpy.mockReturnValue('prewarmed-single-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        singleCss: true,
        expectedBaseFiles: ['src/page.tsx', 'src/late.tsx'],
        prewarmedFiles: ['src/page.tsx', 'src/late.tsx'],
        quietMs: 5000,
      }),
    )

    const t0 = Date.now()
    const res = await httpRequest(port, 'GET', '/css?waitForIdle=true')

    expect(res.status).toBe(200)
    expect(res.body).toBe('prewarmed-single-css')
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(codeExtractSpy).not.toHaveBeenCalled()

    coordinator.close()
  })

  // T5: the deterministic wait blocks base css until a still-missing
  // expectedBaseFile arrives — even after the idle threshold elapses with
  // nothing in flight. This is exactly the gap-between-waves case the old idle
  // heuristic resolved too early (dropping late files' styles).
  it('blocks base css until a missing expectedBaseFile is extracted', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        expectedBaseFiles: ['src/a.tsx', 'src/late.tsx'],
        idleThresholdMs: 50,
      }),
    )
    await extract(port, 'src/a.tsx')

    let resolved = false
    const cssPromise = httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    ).then((r) => {
      resolved = true
      return r
    })
    // Idle threshold (50ms) elapses and nothing is in flight, yet src/late.tsx
    // is still missing -> must NOT resolve.
    await new Promise((r) => setTimeout(r, 300))
    expect(resolved).toBe(false)

    await extract(port, 'src/late.tsx')
    const res = await cssPromise
    expect(res.status).toBe(200)
    expect(res.body).toBe('base-css')

    coordinator.close()
  })

  // T7: when a known member never reports and extraction goes quiet, the wait
  // gives up early with an error naming it. Production plugin builds take the
  // deterministic prewarmed path instead and never get here.
  it('fails a bucket after the quiet window when a member is never compiled', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui-1.css'))
    getCssSpy.mockReturnValue('bucket-css')
    const canonicalMap = { 'src/phantom.tsx': 'src/bucket.tsx' }
    const { coordinator, port } = await startAndGetPort(
      makeOptions({ canonicalMap, quietMs: 100, maxWaitMs: 10_000 }),
    )
    await extract(port, 'src/bucket.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?fileNum=1&importMainCss=true&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(500)
    expect(res.body).toBe(
      '[devup-ui] coordinator: bucket "src/bucket.tsx" is incomplete (no extraction for 100ms); refusing to serve partial CSS. Files not extracted: src/phantom.tsx.',
    )
    // Ended by the quiet window (~100ms), NOT the 10s wall-clock backstop.
    expect(elapsed).toBeLessThan(5000)

    coordinator.close()
  })

  // T8: the same quiet window ends a base wait whose expected file never
  // reports when the caller did not seed prewarmed completion state.
  it('fails base css after the quiet window when an expectedBaseFile is never compiled', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        expectedBaseFiles: ['src/a.tsx', 'src/phantom.tsx'],
        quietMs: 100,
        maxWaitMs: 10_000,
      }),
    )
    await extract(port, 'src/a.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(500)
    expect(res.body).toBe(
      '[devup-ui] coordinator: base CSS is incomplete (no extraction for 100ms); refusing to serve partial CSS. Files not extracted: src/phantom.tsx.',
    )
    // Quiet exit (~100ms), not the 10s backstop.
    expect(elapsed).toBeLessThan(5000)

    coordinator.close()
  })

  // T6: a phantom expectedBaseFile that never extracts ends the wait via the
  // dormant maxWaitMs backstop with an error instead of hanging the build.
  it('fails a phantom expectedBaseFile via maxWaitMs', async () => {
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const { coordinator, port } = await startAndGetPort(
      makeOptions({
        expectedBaseFiles: ['src/a.tsx', 'src/phantom.tsx'],
        maxWaitMs: 150,
      }),
    )
    await extract(port, 'src/a.tsx')

    const t0 = Date.now()
    const res = await httpRequest(
      port,
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )
    const elapsed = Date.now() - t0

    expect(res.status).toBe(500)
    expect(res.body).toBe(
      '[devup-ui] coordinator: base CSS is incomplete (not complete after 150ms); refusing to serve partial CSS. Files not extracted: src/phantom.tsx.',
    )
    expect(elapsed).toBeGreaterThanOrEqual(150)

    coordinator.close()
  })

  it("never completes one app's CSS with another app's extractions", async () => {
    // Given: two apps in one process that expect the same base files.
    codeExtractSpy.mockReturnValue(extractResult('devup-ui.css'))
    getCssSpy.mockReturnValue('base-css')
    const app = (name: string) =>
      makeOptions({
        distDir: join(tmpDir, `wait-${name}`),
        coordinatorPortFile: join(tmpDir, `wait-${name}`, 'coordinator.port'),
        expectedBaseFiles: ['src/a.tsx', 'src/b.tsx'],
        quietMs: 100,
        maxWaitMs: 10_000,
      })
    const one = app('one')
    const two = app('two')
    const first = startCoordinator(one)
    const second = startCoordinator(two)
    await new Promise((r) => setTimeout(r, 100))
    const portOf = (options: CoordinatorOptions) =>
      parseInt(
        (
          writeFileSyncSpy.mock.calls.findLast(
            ([path]: unknown[]) => path === options.coordinatorPortFile,
          ) as [string, string]
        )[1],
      )

    // When: each app extracts a different one of those files.
    await extract(portOf(one), 'src/a.tsx')
    await extract(portOf(two), 'src/b.tsx')

    // Then: the first app still misses the file only the second extracted,
    // so its build fails instead of serving partial CSS.
    const res = await httpRequest(
      portOf(one),
      'GET',
      '/css?importMainCss=false&waitForIdle=true',
    )
    expect(res.status).toBe(500)
    expect(res.body).toBe(
      '[devup-ui] coordinator: base CSS is incomplete (no extraction for 100ms); refusing to serve partial CSS. Files not extracted: src/b.tsx.',
    )

    first.close()
    second.close()
  })
})

describe('coordinator transform cache', () => {
  function extractResult(code: string, dependencies: string[] = []) {
    return {
      code,
      map: undefined,
      cssFile: 'devup-ui-1.css',
      updatedBaseStyle: false,
      dependencies,
      free: mock(),
      [Symbol.dispose]: mock(),
    }
  }

  async function start() {
    const coordinator = startCoordinator(makeOptions())
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    return { coordinator, port }
  }

  async function extract(
    port: number,
    code: string,
    resourcePath = join(process.cwd(), 'src', 'A.tsx'),
  ) {
    const res = await httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({ filename: 'src/A.tsx', code, resourcePath }),
    )
    return { status: res.status, ...JSON.parse(res.body) }
  }

  it('answers the second compile of an unchanged module without WASM', async () => {
    getCssSpy.mockReturnValue('css')
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')
    codeExtractSpy.mockImplementation((_filename: string, code: string) =>
      extractResult(`out:${code}`),
    )
    const { coordinator, port } = await start()

    // Server and client graphs compile the same source.
    expect((await extract(port, 'v1')).code).toBe('out:v1')
    const writes = writeFileSpy.mock.calls.length
    expect(await extract(port, 'v1')).toMatchObject({
      status: 200,
      code: 'out:v1',
      cssFile: 'devup-ui-1.css',
    })
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)
    // Nothing changed, so nothing is written again.
    expect(writeFileSpy.mock.calls.length).toBe(writes)

    // An edit extracts again, and so does going back: the sheet then holds
    // the edit's styles, not the first source's.
    await extract(port, 'v2')
    await extract(port, 'v1')
    expect(codeExtractSpy).toHaveBeenCalledTimes(3)

    // The CSS directory is part of the output.
    await extract(port, 'v1', join(process.cwd(), 'src', 'nested', 'A.tsx'))
    expect(codeExtractSpy).toHaveBeenCalledTimes(4)

    coordinator.close()
  })

  it('extracts again once a file the extraction read changes', async () => {
    const tokens = join(tmpDir, 'cache-tokens.ts')
    const later = join(tmpDir, 'cache-later.ts')
    await Bun.write(tokens, 'export const a = 1')
    codeExtractSpy.mockImplementation(() =>
      extractResult('out', [tokens, later]),
    )
    const { coordinator, port } = await start()

    await extract(port, 'src')
    await extract(port, 'src')
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)

    await Bun.write(tokens, 'export const a = 22')
    await extract(port, 'src')
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)

    // A dependency that did not exist and now does counts as a change too.
    await Bun.write(later, 'export const b = 1')
    await extract(port, 'src')
    expect(codeExtractSpy).toHaveBeenCalledTimes(3)

    coordinator.close()
  })

  it('never answers from a cache entry an extraction error replaced', async () => {
    codeExtractSpy.mockImplementation(() => extractResult('out'))
    const { coordinator, port } = await start()

    await extract(port, 'src')
    codeExtractSpy.mockImplementationOnce(() => {
      throw new Error('parse error')
    })
    // Same filename, new source that fails.
    expect((await extract(port, 'broken')).status).toBe(500)
    await extract(port, 'src')
    expect(codeExtractSpy).toHaveBeenCalledTimes(3)

    coordinator.close()
  })

  it('keeps the cached extractions of different apps apart', async () => {
    // Given: two apps in one process with the same CSS directory, so only the
    // app tells their extractions of the same source apart.
    codeExtractSpy.mockImplementation((_filename: string, code: string) =>
      extractResult(`out:${code}`),
    )
    const app = (name: string) =>
      makeOptions({
        distDir: join(tmpDir, `cache-${name}`),
        coordinatorPortFile: join(tmpDir, `cache-${name}`, 'coordinator.port'),
      })
    const one = app('one')
    const two = app('two')
    const first = startCoordinator(one)
    const second = startCoordinator(two)
    await new Promise((r) => setTimeout(r, 100))
    const portOf = (options: CoordinatorOptions) =>
      parseInt(
        (
          writeFileSyncSpy.mock.calls.findLast(
            ([path]: unknown[]) => path === options.coordinatorPortFile,
          ) as [string, string]
        )[1],
      )

    // When: the first app extracts a file, then the second app the same file
    // with the same source.
    await extract(portOf(one), 'v1')
    await extract(portOf(two), 'v1')

    // Then: the second app's sheet never saw that source, so it extracts too;
    // each app then answers its own repeat from its own cache.
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
    await extract(portOf(one), 'v1')
    await extract(portOf(two), 'v1')
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)

    first.close()
    second.close()
  })
})

describe('coordinator theme reload', () => {
  async function start(theme: CoordinatorOptions['theme']) {
    const coordinator = startCoordinator(makeOptions({ theme }))
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    return { coordinator, port }
  }

  function extract(port: number) {
    return httpRequest(
      port,
      'POST',
      '/extract',
      JSON.stringify({
        filename: 'src/A.tsx',
        code: 'c',
        resourcePath: join(process.cwd(), 'src', 'A.tsx'),
      }),
    )
  }

  it('registers the theme again once one of its files changes', async () => {
    codeExtractSpy.mockReturnValue({
      code: 'code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    })
    getCssSpy.mockReturnValue('css')
    const devupFile = join(tmpDir, 'theme-devup.json')
    const extended = join(tmpDir, 'theme-extended.json')
    await Bun.write(devupFile, '{}')
    // `extended` does not exist yet: creating it is a change too.
    const reload = mock(() => [devupFile, extended])
    const { coordinator, port } = await start({
      files: [devupFile, extended],
      reload,
    })

    await httpRequest(port, 'GET', '/css')
    await extract(port)
    expect(reload).not.toHaveBeenCalled()

    await Bun.write(devupFile, '{"theme":{"colors":{}}}')
    expect((await httpRequest(port, 'GET', '/css')).status).toBe(200)
    expect(reload).toHaveBeenCalledTimes(1)
    await httpRequest(port, 'GET', '/css')
    expect(reload).toHaveBeenCalledTimes(1)

    await Bun.write(extended, '{}')
    expect((await extract(port)).status).toBe(200)
    expect(reload).toHaveBeenCalledTimes(2)

    coordinator.close()
  })

  it('extracts an unchanged module again once the theme reloads', async () => {
    codeExtractSpy.mockImplementation(() => ({
      code: 'code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      dependencies: [],
      free: mock(),
      [Symbol.dispose]: mock(),
    }))
    getCssSpy.mockReturnValue('css')
    const devupFile = join(tmpDir, 'theme-cached.json')
    await Bun.write(devupFile, '{}')
    // A source that exists, so a repeated extraction keeps its cache entry
    const resourcePath = join(tmpDir, 'theme-cached.tsx')
    await Bun.write(resourcePath, 'c')
    const reload = mock(() => [devupFile])
    const { coordinator, port } = await start({ files: [devupFile], reload })
    const extractSource = () =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({ filename: 'src/A.tsx', code: 'c', resourcePath }),
      )

    await extractSource()
    await extractSource()
    expect(codeExtractSpy).toHaveBeenCalledTimes(1)

    // The cached output was made under the old theme, so it goes
    await Bun.write(devupFile, '{"theme":{"colors":{"primary":"red"}}}')
    expect((await httpRequest(port, 'GET', '/css')).status).toBe(200)
    expect(reload).toHaveBeenCalledTimes(1)
    expect((await extractSource()).status).toBe(200)
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)

    // and the new theme's output is cached again
    await extractSource()
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)

    coordinator.close()
  })

  it('reports a theme that fails to load and retries on the next request', async () => {
    const devupFile = join(tmpDir, 'theme-broken.json')
    await Bun.write(devupFile, '{}')
    const reload = mock((): string[] => {
      throw new Error('invalid theme')
    })
    const { coordinator, port } = await start({ files: [devupFile], reload })

    await Bun.write(devupFile, '{"theme":1}')
    const css = await httpRequest(port, 'GET', '/css')
    expect(css).toEqual({ status: 500, body: 'invalid theme' })
    reload.mockImplementation(() => {
      throw 'still invalid'
    })
    expect(await httpRequest(port, 'GET', '/css')).toEqual({
      status: 500,
      body: 'still invalid',
    })
    const extracted = await extract(port)
    expect(extracted.status).toBe(500)
    expect(JSON.parse(extracted.body)).toEqual({ error: 'still invalid' })
    expect(reload).toHaveBeenCalledTimes(3)

    coordinator.close()
  })
})

describe('coordinator deleted sources', () => {
  it('checks siblings together and confirms uncertain entries individually', async () => {
    const dir = join(tmpDir, 'siblings')
    fs.mkdirSync(dir)
    const files = Array.from({ length: 10 }, (_, i) => join(dir, `${i}.tsx`))
    for (const file of files) await Bun.write(file, 'code')
    using removeFile = spyOn(wasm, 'removeFile').mockReturnValue(false)
    codeExtractSpy.mockImplementation(() => ({
      code: 'code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }))
    const coordinator = startCoordinator(makeOptions())
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const extract = (resourcePath: string) =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({ filename: resourcePath, code: 'code', resourcePath }),
      )
    using open = spyOn(fs, 'opendirSync')
    using exists = spyOn(fs, 'existsSync')
    for (const file of files) await extract(file)
    expect(open).not.toHaveBeenCalled()

    // Keep the old existence check for non-files and names missing from the
    // directory listing, including paths replaced by directories.
    fs.unlinkSync(files[0])
    fs.mkdirSync(files[0])
    fs.unlinkSync(files[1])
    expect((await extract(files[2])).status).toBe(200)
    expect(open).toHaveBeenCalledTimes(1)
    expect(exists.mock.calls).toEqual([[files[0]], [files[1]]])
    expect(removeFile.mock.calls).toEqual([[files[1]]])

    // Never trust a previous listing if the directory cannot be read.
    exists.mockClear()
    open.mockImplementationOnce(() => {
      throw new Error('cannot list directory')
    })
    fs.unlinkSync(files[3])
    expect((await extract(files[2])).status).toBe(200)
    expect(exists).toHaveBeenCalledTimes(9)
    expect(removeFile.mock.calls).toEqual([[files[1]], [files[3]]])

    // A bounded prefix in a large directory may miss every tracked file.
    // In that case subsequent edits should just check each path.
    const other = join(tmpDir, 'unrelated')
    fs.mkdirSync(other)
    for (let i = 0; i < 40; i++) await Bun.write(join(other, String(i)), '')
    const listing = fs.opendirSync(other)
    using read = spyOn(listing, 'readSync')
    open.mockReturnValueOnce(listing)
    open.mockClear()
    exists.mockClear()
    expect((await extract(files[2])).status).toBe(200)
    expect(read).toHaveBeenCalledTimes(16)
    fs.unlinkSync(files[4])
    expect((await extract(files[2])).status).toBe(200)
    expect(open).toHaveBeenCalledTimes(1)
    expect(exists).toHaveBeenCalledTimes(16)
    expect(removeFile.mock.calls.at(-1)).toEqual([files[4]])
    coordinator.close()
  })

  it('forgets the files deleted since when a file is extracted again', async () => {
    // Given: three extracted files, two of which are deleted later
    using removeFile = spyOn(wasm, 'removeFile').mockImplementation(
      (filename) => filename === 'src/Styled.tsx',
    )
    const deleted = new Set<string>()
    using existsSync = spyOn(fs, 'existsSync').mockImplementation(
      (path) => !deleted.has(String(path)),
    )
    codeExtractSpy.mockImplementation(() => ({
      code: 'code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }))
    getCssSpy.mockReturnValue('base')
    exportSheetSpy.mockReturnValue('sheet')
    exportClassMapSpy.mockReturnValue('classes')
    exportFileMapSpy.mockReturnValue('files')
    const coordinator = startCoordinator(makeOptions())
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const extract = (filename: string) =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename,
          code: 'c',
          resourcePath: join(tmpDir, filename),
        }),
      )
    for (const filename of ['src/Plain.tsx', 'src/Styled.tsx', 'src/App.tsx'])
      await extract(filename)
    expect(existsSync).not.toHaveBeenCalled()

    // When: an edit of a file that stays, after both were deleted
    deleted.add(join(tmpDir, 'src/Plain.tsx'))
    deleted.add(join(tmpDir, 'src/Styled.tsx'))
    writeFileSpy.mockClear()
    await extract('src/App.tsx')
    await flushCoordinatorWrites()

    // Then: the engine forgets both, and the sheets are written again
    expect(removeFile.mock.calls).toEqual([
      ['src/Plain.tsx'],
      ['src/Styled.tsx'],
    ])
    const written = new Map(
      writeFileSpy.mock.calls.map(([path, data]) => [finalPath(path), data]),
    )
    expect(written.get(join(tmpDir, 'sheet.json'))).toBe('sheet')
    expect(written.get(join(tmpDir, 'classMap.json'))).toBe('classes')
    expect(written.get(join(tmpDir, 'fileMap.json'))).toBe('files')
    expect(
      String(written.get(join(tmpDir, 'css', 'devup-ui.css'))),
    ).toStartWith('base\n/* ')

    // When: another edit finds nothing deleted since, or nothing to forget
    writeFileSpy.mockClear()
    await extract('src/App.tsx')
    deleted.add(join(tmpDir, 'src/App.tsx'))
    await extract('src/App.tsx')
    await flushCoordinatorWrites()
    expect(removeFile.mock.calls.length).toBe(3)
    expect(writeFileSpy).not.toHaveBeenCalled()
    coordinator.close()
  })

  it('extracts a deleted file again when it comes back unchanged', async () => {
    // Given: two cached extractions, one of whose files is then deleted
    using removeFile = spyOn(wasm, 'removeFile').mockReturnValue(true)
    const deleted = new Set<string>()
    using _existsSync = spyOn(fs, 'existsSync').mockImplementation(
      (path) => !deleted.has(String(path)),
    )
    codeExtractSpy.mockImplementation(() => ({
      code: 'code',
      map: undefined,
      cssFile: undefined,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }))
    getCssSpy.mockReturnValue('base')
    exportSheetSpy.mockReturnValue('sheet')
    exportClassMapSpy.mockReturnValue('classes')
    exportFileMapSpy.mockReturnValue('files')
    const coordinator = startCoordinator(makeOptions())
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const extract = (filename: string) =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename,
          code: 'c',
          resourcePath: join(tmpDir, filename),
        }),
      )
    await extract('src/Gone.tsx')
    await extract('src/App.tsx')
    deleted.add(join(tmpDir, 'src/Gone.tsx'))
    await extract('src/App.tsx')
    expect(removeFile.mock.calls).toEqual([['src/Gone.tsx']])
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)

    // When: the file is restored with the same source
    deleted.clear()
    await extract('src/Gone.tsx')

    // Then: its styles left the sheet, so it is extracted again
    expect(codeExtractSpy).toHaveBeenCalledTimes(3)
    coordinator.close()
  })
})

describe('coordinator state writes', () => {
  /** Start a coordinator whose extractions all add `devup-ui-1.css` styles */
  async function start(
    overrides: Partial<CoordinatorOptions> = {},
    cssFile = 'devup-ui-1.css',
  ) {
    codeExtractSpy.mockImplementation(() => ({
      code: 'code',
      map: undefined,
      cssFile,
      updatedBaseStyle: false,
      free: mock(),
      [Symbol.dispose]: mock(),
    }))
    getCssSpy.mockReturnValue('per-file-css')
    exportClassMapSpy.mockReturnValue('classmap-json')
    exportFileMapSpy.mockReturnValue('filemap-json')
    const options = makeOptions(overrides)
    const coordinator = startCoordinator(options)
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls[0] as [string, string])[1],
    )
    const extract = (filename: string) =>
      httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename,
          code: `const x = <Box bg="red" /> // ${filename}`,
          resourcePath: join(process.cwd(), filename),
        }),
      )
    const sheetWrites = () =>
      writeFileSpy.mock.calls
        .filter(([path]) => finalPath(path) === options.sheetFile)
        .map(([, data]) => data)
    return { coordinator, extract, sheetWrites }
  }

  it('does not scan for deleted files on repeated production requests', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const { coordinator, extract, sheetWrites } = await start({ watch: false })
    using existsSync = spyOn(fs, 'existsSync').mockReturnValue(true)

    const first = await extract('src/A.tsx')
    expect(first.status).toBe(200)
    expect((await extract('src/B.tsx')).status).toBe(200)
    expect(await extract('src/A.tsx')).toEqual(first)

    expect(existsSync).not.toHaveBeenCalled()
    expect(codeExtractSpy).toHaveBeenCalledTimes(2)
    expect(sheetWrites()).toEqual(['sheet-json'])
    coordinator.close()
  })

  it('writes a state no extraction changed once', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const { coordinator, extract, sheetWrites } = await start()

    expect((await extract('src/A.tsx')).status).toBe(200)
    expect((await extract('src/B.tsx')).status).toBe(200)
    expect((await extract('src/C.tsx')).status).toBe(200)

    expect(sheetWrites()).toEqual(['sheet-json'])
    coordinator.close()
  })

  it('writes every state that changed, also back to an earlier one', async () => {
    const sheets = ['sheet-1', 'sheet-2', 'sheet-1']
    exportSheetSpy.mockImplementation(() => sheets.shift())
    const { coordinator, extract, sheetWrites } = await start()

    for (const file of ['src/A.tsx', 'src/B.tsx', 'src/C.tsx'])
      expect((await extract(file)).status).toBe(200)

    expect(sheetWrites()).toEqual(['sheet-1', 'sheet-2', 'sheet-1'])
    coordinator.close()
  })

  it('writes the same state again once its write failed', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    let failures = 1
    writeFileSpy.mockImplementation(
      (path: unknown, _data: unknown, encOrCb: unknown, maybeCb?: unknown) => {
        const cb = (typeof encOrCb === 'function' ? encOrCb : maybeCb) as (
          error: Error | null,
        ) => void
        if (finalPath(path) === join(tmpDir, 'sheet.json') && failures-- > 0)
          cb(new Error('disk full'))
        else cb(null)
      },
    )
    const { coordinator, extract, sheetWrites } = await start()

    // The extraction whose state is not written fails,
    expect((await extract('src/A.tsx')).status).toBe(500)
    // and the next one writes the same state again.
    expect((await extract('src/B.tsx')).status).toBe(200)
    expect((await extract('src/C.tsx')).status).toBe(200)

    expect(sheetWrites()).toEqual(['sheet-json', 'sheet-json'])
    coordinator.close()
  })

  it('answers the same state only once its running write is done', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const held: (() => void)[] = []
    writeFileSpy.mockImplementation(
      (path: unknown, _data: unknown, encOrCb: unknown, maybeCb?: unknown) => {
        const cb = (typeof encOrCb === 'function' ? encOrCb : maybeCb) as (
          error: Error | null,
        ) => void
        if (finalPath(path) === join(tmpDir, 'sheet.json'))
          held.push(() => cb(null))
        else cb(null)
      },
    )
    const { coordinator, extract, sheetWrites } = await start()

    let answered = 0
    const first = extract('src/A.tsx').then((res) => {
      answered++
      return res
    })
    for (let tick = 0; tick < 200 && held.length === 0; tick++)
      await new Promise((r) => setTimeout(r, 5))
    const second = extract('src/B.tsx').then((res) => {
      answered++
      return res
    })
    await new Promise((r) => setTimeout(r, 50))
    // Neither answers before the state is on disk,
    expect(answered).toBe(0)

    for (const release of held.splice(0)) release()
    expect((await first).status).toBe(200)
    expect((await second).status).toBe(200)
    // which one write put there.
    expect(sheetWrites()).toEqual(['sheet-json'])
    coordinator.close()
  })

  /** Hold every write of a file `held` picks until it is released */
  function holdWrites(held: (path: string) => boolean) {
    const releases: (() => void)[] = []
    writeFileSpy.mockImplementation(
      (path: unknown, _data: unknown, encOrCb: unknown, maybeCb?: unknown) => {
        const cb = (typeof encOrCb === 'function' ? encOrCb : maybeCb) as (
          error: Error | null,
        ) => void
        if (held(finalPath(path))) releases.push(() => cb(null))
        else cb(null)
      },
    )
    return releases
  }

  it('answers before the state and per-file CSS are written when they persist in the background', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const cssDir = join(tmpDir, 'css')
    const releases = holdWrites(
      (path) =>
        path === join(tmpDir, 'sheet.json') ||
        path === join(cssDir, 'devup-ui-1.css'),
    )
    const { coordinator, extract, sheetWrites } = await start({
      persistInBackground: true,
    })

    // Turbopack reads neither: the answer does not wait for them,
    expect((await extract('src/A.tsx')).status).toBe(200)
    expect(releases).toHaveLength(2)
    expect(sheetWrites()).toEqual(['sheet-json'])
    // which still finish afterwards.
    for (const release of releases.splice(0)) release()
    await flushCoordinatorWrites()
    expect(
      writeFileSpy.mock.calls.some(
        ([path]) => finalPath(path) === join(tmpDir, 'stateManifest.json'),
      ),
    ).toBe(true)
    coordinator.close()
  })

  it('waits for devup-ui.css, which Turbopack watches, also when the state persists in the background', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const cssFile = join(tmpDir, 'css', 'devup-ui.css')
    const releases = holdWrites((path) => path === cssFile)
    const { coordinator, extract } = await start(
      { persistInBackground: true, singleCss: true },
      'devup-ui.css',
    )

    let answered = false
    const response = extract('src/A.tsx').then((res) => {
      answered = true
      return res
    })
    for (let tick = 0; tick < 200 && releases.length === 0; tick++)
      await new Promise((r) => setTimeout(r, 5))
    await new Promise((r) => setTimeout(r, 50))
    expect(answered).toBe(false)

    for (const release of releases.splice(0)) release()
    expect((await response).status).toBe(200)
    coordinator.close()
  })

  it('reports a failed background write and writes the same state again', async () => {
    exportSheetSpy.mockReturnValue('sheet-json')
    const errorSpy = spyOn(console, 'error').mockImplementation(() => {})
    let failures = 1
    writeFileSpy.mockImplementation(
      (path: unknown, _data: unknown, encOrCb: unknown, maybeCb?: unknown) => {
        const cb = (typeof encOrCb === 'function' ? encOrCb : maybeCb) as (
          error: Error | null,
        ) => void
        if (finalPath(path) === join(tmpDir, 'sheet.json') && failures-- > 0)
          cb(new Error('disk full'))
        else cb(null)
      },
    )
    const { coordinator, extract, sheetWrites } = await start({
      persistInBackground: true,
    })

    // The extraction does not wait for the write, so it does not fail;
    expect((await extract('src/A.tsx')).status).toBe(200)
    await flushCoordinatorWrites()
    // the failure is reported instead,
    expect(errorSpy).toHaveBeenCalledWith(
      '[devup-ui] coordinator: a background write failed',
      expect.objectContaining({ message: 'disk full' }),
    )
    // and the next extraction writes the same state again.
    expect((await extract('src/B.tsx')).status).toBe(200)
    await flushCoordinatorWrites()
    expect(sheetWrites()).toEqual(['sheet-json', 'sheet-json'])
    errorSpy.mockRestore()
    coordinator.close()
  })
})

describe('coordinator versioned per-file CSS', () => {
  const baseCssWrites = () =>
    writeFileSpy.mock.calls.filter((call: unknown[]) =>
      String(call[0]).endsWith('devup-ui.css'),
    ).length

  function result(
    overrides: Partial<{
      cssFile: string
      css: string | undefined
      updatedBaseStyle: boolean
    }> = {},
  ) {
    return {
      code: 'import "./../../df/devup-ui/devup-ui-5.css";\nimport "./../../df/devup-ui/devup-ui-7.css";',
      map: undefined,
      cssFile: 'devup-ui-5.css',
      updatedBaseStyle: false,
      css: '.a{color:red}',
      free: mock(),
      [Symbol.dispose]: mock(),
      ...overrides,
    }
  }

  async function start(overrides: Partial<CoordinatorOptions> = {}) {
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')
    const coordinator = startCoordinator(
      makeOptions({ versionCss: true, ...overrides }),
    )
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls.at(-1) as [string, string])[1],
    )
    const extract = async (code: string, filename = 'src/A.tsx') => {
      const res = await httpRequest(
        port,
        'POST',
        '/extract',
        JSON.stringify({
          filename,
          code,
          // A file that exists, so it is never forgotten as deleted
          resourcePath: import.meta.path,
        }),
      )
      return JSON.parse(res.body).code as string
    }
    const css = (query: string) => httpRequest(port, 'GET', `/css?${query}`)
    return { coordinator, extract, css }
  }

  it('names the stylesheet a file owns after its content, without rewriting devup-ui.css', async () => {
    let fileCss = 'one'
    getCssSpy.mockImplementation((fileNum: number | null) =>
      fileNum === null ? 'base' : `${fileCss}-${fileNum}`,
    )
    const readCss = mock(() => '.a{color:red}')
    codeExtractSpy.mockImplementation(() => ({
      ...result(),
      get css() {
        return readCss()
      },
    }))
    const { coordinator, extract, css } = await start()

    const code = await extract('v1')
    const version = cssVersion('one-5')
    // Only its own stylesheet is versioned
    expect(code).toBe(
      `import "./../../df/devup-ui/devup-ui.css?fileNum=5&v=${version}";\nimport "./../../df/devup-ui/devup-ui.css?fileNum=7";`,
    )
    expect(baseCssWrites()).toBe(0)
    expect(readCss).not.toHaveBeenCalled()
    // The extracted stylesheet is written once, from the same content
    expect(getCssSpy.mock.calls.filter(([n]) => n === 5)).toHaveLength(1)

    // New content, new name: Turbopack compiles it with the markup
    fileCss = 'two'
    expect(await extract('v2')).toContain(`v=${cssVersion('two-5')}`)
    const served = await css(
      `fileNum=5&v=${cssVersion('two-5')}&importMainCss=true`,
    )
    expect(served.body).toBe('two-5')
    expect(baseCssWrites()).toBe(0)
    coordinator.close()
  })

  it('rewrites devup-ui.css once a version served other content is named again', async () => {
    let fileCss = 'one'
    getCssSpy.mockImplementation((fileNum: number | null) =>
      fileNum === null ? 'base' : fileCss,
    )
    codeExtractSpy.mockImplementation(() => result())
    const { coordinator, extract, css } = await start()

    await extract('v1')
    // A newer extraction landed before Turbopack read the first version
    fileCss = 'two'
    await extract('v2')
    const stale = await css(
      `fileNum=5&v=${cssVersion('one')}&importMainCss=true`,
    )
    expect(stale.body).toBe('two')
    // A version served its own content is not remembered
    await css(`fileNum=5&v=${cssVersion('two')}&importMainCss=true`)
    expect(baseCssWrites()).toBe(0)

    // Back to the first content: what Turbopack kept for it is wrong
    fileCss = 'one'
    await extract('v1 again')
    expect(baseCssWrites()).toBe(1)
    // Only once: Turbopack reads it again after that rewrite
    await extract('v1 once more')
    expect(baseCssWrites()).toBe(1)

    // Also when the extraction is answered from the cache
    fileCss = 'two'
    await css(`fileNum=5&v=${cssVersion('one')}&importMainCss=true`)
    fileCss = 'one'
    await extract('v1 once more')
    expect(codeExtractSpy).toHaveBeenCalledTimes(4)
    expect(baseCssWrites()).toBe(2)
    coordinator.close()
  })

  it('rewrites devup-ui.css once when the base style changed as well', async () => {
    let fileCss = 'one'
    getCssSpy.mockImplementation((fileNum: number | null) =>
      fileNum === null ? 'base' : fileCss,
    )
    codeExtractSpy.mockImplementation(() => result({ updatedBaseStyle: true }))
    const { coordinator, extract, css } = await start()

    fileCss = 'two'
    await css(`fileNum=5&v=${cssVersion('one')}&importMainCss=true`)
    fileCss = 'one'
    await extract('v1')
    expect(baseCssWrites()).toBe(1)
    coordinator.close()
  })

  it('keeps unversioned imports for shared buckets and single CSS', async () => {
    getCssSpy.mockReturnValue('css')
    codeExtractSpy.mockImplementation(() => result())
    // src/B.tsx is collapsed into the bucket of src/A.tsx
    const collapsed = await start({
      canonicalMap: { 'src/B.tsx': 'src/A.tsx' },
    })
    expect(await collapsed.extract('a')).not.toContain('&v=')
    expect(await collapsed.extract('b', 'src/B.tsx')).not.toContain('&v=')
    // Both still re-run every stylesheet through devup-ui.css
    expect(baseCssWrites()).toBe(2)
    collapsed.coordinator.close()
    resetCoordinator()

    const readCss = mock(() => '.a{color:red}')
    codeExtractSpy.mockImplementation(() => ({
      ...result({ cssFile: 'devup-ui.css' }),
      get css() {
        return readCss()
      },
    }))
    const single = await start({ singleCss: true })
    expect(await single.extract('a')).not.toContain('?fileNum')
    expect(readCss).not.toHaveBeenCalled()
    single.coordinator.close()
    resetCoordinator()

    // Even a file owning its bucket may have an unnumbered stylesheet.
    const unnumbered = await start()
    await unnumbered.extract('a')
    expect(readCss).toHaveBeenCalledTimes(1)
    unnumbered.coordinator.close()
  })

  it('leaves a file without a numbered stylesheet unversioned', async () => {
    getCssSpy.mockReturnValue('css')
    codeExtractSpy.mockImplementation(() =>
      result({ cssFile: undefined, css: undefined }),
    )
    const { coordinator, extract } = await start()
    expect(await extract('a')).not.toContain('&v=')
    coordinator.close()
  })
})

describe('coordinator structure', () => {
  function result() {
    return {
      code: 'import "./devup-ui-5.css";',
      map: undefined,
      cssFile: 'devup-ui-5.css',
      updatedBaseStyle: false,
      css: '.a{color:red}',
      dependencies: ['src/dep.ts'],
      free: mock(),
      [Symbol.dispose]: mock(),
    }
  }

  function makeRoot() {
    const root = fs.mkdtempSync(join(process.cwd(), '.tmp-coordinator-'))
    return root
  }

  async function start(
    root: string,
    structure: Partial<NonNullable<CoordinatorOptions['structure']>>,
    overrides: Partial<CoordinatorOptions> = {},
  ) {
    exportSheetSpy.mockReturnValue('{}')
    exportClassMapSpy.mockReturnValue('{}')
    exportFileMapSpy.mockReturnValue('{}')
    getCssSpy.mockReturnValue('css')
    codeExtractSpy.mockImplementation(() => result())
    const coordinator = startCoordinator(
      makeOptions({
        versionCss: true,
        structure: {
          root,
          ignore: [],
          stampDir: join(tmpDir, 'stamps'),
          initial: {
            canonicalMap: {},
            sources: new Map(),
            compiled: new Set(),
            removed: [],
          },
          plan: () => ({
            canonicalMap: {},
            sources: new Map(),
            compiled: new Set(),
            removed: [],
          }),
          reserve: mock(),
          signature: (_, code) => code,
          ...structure,
        },
        ...overrides,
      }),
    )
    await new Promise((r) => setTimeout(r, 100))
    const port = parseInt(
      (writeFileSyncSpy.mock.calls.at(-1) as [string, string])[1],
    )
    const extract = async (
      filename: string,
      code: string,
      resourcePath: string = import.meta.path,
    ) =>
      JSON.parse(
        (
          await httpRequest(
            port,
            'POST',
            '/extract',
            JSON.stringify({ filename, code, resourcePath }),
          )
        ).body,
      ) as { code: string; dependencies: string[] }
    return { coordinator, extract }
  }

  const written = (path: string) =>
    writeFileSpy.mock.calls.filter(([file]) => finalPath(file) === path).length
  const rel = (path: string) =>
    relative(process.cwd(), path).replaceAll('\\', '/')

  it('checks paths once during a replan and still checks a moved source', async () => {
    const root = makeRoot()
    try {
      const file = rel(join(root, 'a.tsx'))
      const { coordinator, extract } = await start(root, {})
      await extract(file, 'first')
      using exists = spyOn(fs, 'existsSync')
      await extract(file, 'second')
      expect(
        exists.mock.calls.filter(([p]) => p === import.meta.path),
      ).toHaveLength(1)
      const moved = join(root, 'absent.tsx')
      await extract(file, 'third', moved)
      expect(exists).toHaveBeenCalledWith(moved)
      coordinator.close()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('plans again before a file whose imports changed extracts, and runs the loaders it moved again', async () => {
    const root = makeRoot()
    try {
      const a = rel(join(root, 'a.tsx'))
      const b = rel(join(root, 'b.tsx'))
      const gone = rel(join(root, 'gone.tsx'))
      const sources = new Map([
        [a, 'a'],
        [b, 'b'],
        [gone, 'gone'],
      ])
      const plan = mock(() => ({
        canonicalMap: { [b]: a },
        sources: new Map([
          [a, 'a2'],
          [b, 'b'],
        ]),
        compiled: new Set<string>(),
        removed: [gone],
      }))
      const { coordinator, extract } = await start(root, {
        initial: {
          canonicalMap: {},
          sources,
          compiled: new Set(),
          removed: [],
        },
        plan,
      })
      const stampDir = join(tmpDir, 'stamps')
      // Every answer depends on the file's stamp
      const first = await extract(b, 'b')
      expect(first.dependencies).toEqual(['src/dep.ts', stampFile(stampDir, b)])
      await extract(gone, 'gone', join(root, 'gone.tsx'))
      expect(plan).not.toHaveBeenCalled()
      const bases = written(join(tmpDir, 'css', 'devup-ui.css'))

      // a now imports b, its only importer: b joins a's stylesheet
      await extract(a, 'a2')
      expect(plan).toHaveBeenCalledTimes(1)
      expect(written(stampFile(stampDir, b))).toBe(1)
      // a extracts under the new plan already, and was never extracted
      expect(written(stampFile(stampDir, a))).toBe(0)
      expect(written(join(tmpDir, 'css', 'devup-ui.css'))).toBe(bases + 1)
      // b extracts again, not from the cache
      codeExtractSpy.mockClear()
      const again = await extract(b, 'b')
      expect(codeExtractSpy).toHaveBeenCalledTimes(1)
      // Shares a's stylesheet now: unversioned
      expect(again.code).not.toContain('&v=')
      coordinator.close()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('plans again when a file comes, and reports what fails', async () => {
    const root = makeRoot()
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const x = rel(join(root, 'x.tsx'))
      let calls = 0
      const plan = mock(() => {
        calls++
        if (calls === 2) throw new Error('plan failed')
        return {
          canonicalMap: calls === 1 ? {} : { [x]: 'other.tsx' },
          sources: new Map<string, string>(),
          compiled: new Set<string>(),
          removed: [],
        }
      })
      const { coordinator, extract } = await start(root, { plan })
      await extract(x, 'x')
      expect(plan).toHaveBeenCalledTimes(1)
      const waitFor = async (check: () => boolean) => {
        const until = Date.now() + 5000
        while (!check() && Date.now() < until)
          await new Promise((r) => setTimeout(r, 20))
      }
      fs.appendFileSync(join(root, 'a.tsx'), '')
      await waitFor(() => warn.mock.calls.length > 0)
      expect(String(warn.mock.calls[0]?.[0])).toContain('plan failed')
      // The stamp of the file it moved fails to write
      writeFileSpy.mockImplementation(
        (path: any, _data: any, _encOrCb: any, maybeCb?: any) => {
          const cb = typeof _encOrCb === 'function' ? _encOrCb : maybeCb
          cb?.(String(path).endsWith('.stamp') ? new Error('disk') : null)
        },
      )
      fs.appendFileSync(join(root, 'b.tsx'), '')
      await waitFor(() => warn.mock.calls.length > 1)
      expect(plan).toHaveBeenCalledTimes(3)
      expect(String(warn.mock.calls[1]?.[0])).toContain('disk')
      coordinator.close()
    } finally {
      warn.mockRestore()
      fs.rmSync(root, { recursive: true, force: true })
    }
  }, 20_000)

  it('stops watching once closed or replaced', async () => {
    const root = makeRoot()
    try {
      const plan = mock(() => ({
        canonicalMap: {},
        sources: new Map(),
        compiled: new Set<string>(),
        removed: [],
      }))
      const first = await start(root, { plan })
      // Next evaluates the config again: the first coordinator stops
      const second = await start(root, { plan })
      second.coordinator.close()
      first.coordinator.close()
      fs.appendFileSync(join(root, 'a.tsx'), '')
      await new Promise((r) => setTimeout(r, 200))
      expect(plan).not.toHaveBeenCalled()
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
