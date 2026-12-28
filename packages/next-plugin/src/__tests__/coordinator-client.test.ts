import * as fs from 'node:fs'
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, spyOn } from 'bun:test'

import {
  callCoordinator,
  type CoordinatorCall,
  type CoordinatorReply,
  resetCoordinatorClient,
  setCoordinatorResponseTimeoutForTesting,
} from '../coordinator-client'
import {
  COORDINATOR_TOKEN_HEADER,
  formatPortFile as formatPortFileWithoutToken,
} from '../coordinator-port'

const TOKEN = 'a'.repeat(64)

/** The port file a coordinator on `port` writes, with `token`. */
function formatPortFile(port: number, token = TOKEN): string {
  return formatPortFileWithoutToken(port, process.pid, token)
}

const dirs: string[] = []
const servers: Server[] = []

function tmp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'devup-client-'))
  dirs.push(dir)
  return dir
}

/**
 * A coordinator stand-in that answers every request carrying `token` with
 * `body`, and refuses the others as the coordinator does.
 */
async function serve(body: string, token = TOKEN): Promise<number> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      if (req.headers[COORDINATOR_TOKEN_HEADER] !== token) {
        res.writeHead(403, { 'Content-Type': 'text/plain' })
        res.end('Forbidden: missing or wrong coordinator token')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      res.end(`${body}:${req.method}:${req.url}:${Buffer.concat(chunks)}`)
    })
  })
  servers.push(server)
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return (server.address() as { port: number }).port
}

/** A port that nothing listens on: bound once, then released. */
async function deadPort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as { port: number }).port
  await new Promise<void>((done) => server.close(() => done()))
  return port
}

function call(
  portFile: string,
  request: CoordinatorCall = { path: '/css', method: 'GET' },
): Promise<CoordinatorReply> {
  return new Promise((done, fail) =>
    callCoordinator(portFile, request, (error, reply) =>
      reply === undefined ? fail(error) : done(reply),
    ),
  )
}

afterEach(async () => {
  resetCoordinatorClient()
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    await new Promise<void>((done) => server.close(() => done()))
  }
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true })
})

describe('callCoordinator', () => {
  it('keeps a separate port for each port file', async () => {
    const dir = tmp()
    const first = join(dir, 'first.port')
    const second = join(dir, 'second.port')
    writeFileSync(first, formatPortFile(await serve('FIRST')))
    writeFileSync(second, formatPortFile(await serve('SECOND')))

    expect((await call(first)).body).toBe('FIRST:GET:/css:')
    expect((await call(second)).body).toBe('SECOND:GET:/css:')
  })

  it('sends a POST body with its status', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, formatPortFile(await serve('APP')))

    expect(
      await call(portFile, { path: '/extract', method: 'POST', body: '{}' }),
    ).toEqual({ statusCode: 200, body: 'APP:POST:/extract:{}' })
  })

  it('follows a coordinator that restarted on a new port', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, formatPortFile(await serve('OLD')))
    expect((await call(portFile)).body).toBe('OLD:GET:/css:')

    // The old coordinator exits and its replacement publishes a new port.
    for (const server of servers.splice(0)) {
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    }
    writeFileSync(portFile, formatPortFile(await serve('NEW')))

    expect((await call(portFile)).body).toBe('NEW:GET:/css:')
  })

  it('retries a reset CSS read once without replaying extraction', async () => {
    let attempts = 0
    const server = createServer((_req, res) => {
      attempts++
      if (attempts === 1) {
        res.write('partial')
        setTimeout(() => res.destroy(), 10)
      } else if (attempts === 2) res.end('ready')
      else res.destroy()
    })
    servers.push(server)
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const portFile = join(tmp(), 'coordinator.port')
    writeFileSync(
      portFile,
      formatPortFile((server.address() as { port: number }).port),
    )

    expect((await call(portFile)).body).toBe('ready')
    expect(attempts).toBe(2)
    await expect(
      call(portFile, { path: '/extract', method: 'POST', body: '{}' }),
    ).rejects.toThrow('Coordinator unreachable')
    expect(attempts).toBe(3)
    await expect(call(portFile)).rejects.toThrow('Coordinator unreachable')
    expect(attempts).toBe(5)
  })

  it('reports a coordinator that still names the port that refused', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const port = await deadPort()
    writeFileSync(portFile, formatPortFile(port))

    await expect(call(portFile)).rejects.toThrow(
      `Coordinator unreachable at 127.0.0.1:${port}`,
    )
  })

  it('reports a restarted coordinator whose new port refuses too', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, formatPortFile(await serve('OLD')))
    await call(portFile)
    for (const server of servers.splice(0)) {
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    }
    const next = await deadPort()
    writeFileSync(portFile, formatPortFile(next))

    await expect(call(portFile)).rejects.toThrow(
      `Coordinator unreachable at 127.0.0.1:${next}`,
    )
  })

  it('reports a coordinator whose port file disappears after it refused', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, formatPortFile(await serve('OLD')))
    await call(portFile)
    for (const server of servers.splice(0)) {
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    }
    unlinkSync(portFile)

    await expect(call(portFile)).rejects.toThrow('Coordinator unreachable at')
  })

  it('waits for a port file that is not completely written yet', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, '')
    const port = await serve('LATE')
    setTimeout(() => writeFileSync(portFile, formatPortFile(port)), 100)

    expect((await call(portFile)).body).toBe('LATE:GET:/css:')
  })

  it('reports a port file that never names a valid port', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, '70000')

    await expect(call(portFile)).rejects.toThrow(
      `Coordinator port file ${portFile} names no valid port and token.`,
    )
  })

  it('waits for the token of a port file written by an older coordinator', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const port = await serve('TOKEN')
    writeFileSync(portFile, formatPortFileWithoutToken(port, process.pid))
    setTimeout(() => writeFileSync(portFile, formatPortFile(port)), 100)

    expect((await call(portFile)).body).toBe('TOKEN:GET:/css:')
  })

  it('sends the token and JSON content type with a POST body', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const seen: (string | undefined)[][] = []
    const server = createServer((req, res) => {
      seen.push([
        req.headers[COORDINATOR_TOKEN_HEADER] as string | undefined,
        req.headers['content-type'],
        req.headers.host,
        req.headers.origin,
      ])
      req.resume()
      req.on('end', () => res.end('ok'))
    })
    servers.push(server)
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const port = (server.address() as { port: number }).port
    writeFileSync(portFile, formatPortFile(port))

    await call(portFile)
    await call(portFile, { path: '/extract', method: 'POST', body: '{}' })
    expect(seen).toEqual([
      [TOKEN, undefined, `127.0.0.1:${port}`, undefined],
      [TOKEN, 'application/json', `127.0.0.1:${port}`, undefined],
    ])
  })

  it('follows a coordinator that restarted on the same port with a new token', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    let accepted = TOKEN
    const server = createServer((req, res) => {
      req.resume()
      req.on('end', () => {
        if (req.headers[COORDINATOR_TOKEN_HEADER] !== accepted) {
          res.writeHead(403)
          res.end('Forbidden')
          return
        }
        res.end(accepted.slice(0, 1))
      })
    })
    servers.push(server)
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const port = (server.address() as { port: number }).port
    writeFileSync(portFile, formatPortFile(port))
    expect((await call(portFile)).body).toBe('a')

    // The replacement took the same port and published its own token.
    accepted = 'b'.repeat(64)
    writeFileSync(portFile, formatPortFile(port, accepted))

    expect(await call(portFile)).toEqual({ statusCode: 200, body: 'b' })
  })

  it('reports a coordinator that refuses the token the port file names', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const port = await serve('OTHER', 'c'.repeat(64))
    writeFileSync(portFile, formatPortFile(port))

    await expect(call(portFile)).rejects.toThrow(
      `Coordinator at 127.0.0.1:${port} (port file ${portFile}) refused the request: Forbidden: missing or wrong coordinator token.`,
    )
  })

  it('reports a new token that is refused too', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const port = await serve('OTHER', 'c'.repeat(64))
    writeFileSync(portFile, formatPortFile(port))
    const read = spyOn(fs, 'readFileSync')
    // The second read finds the token the stand-in refuses as well.
    read.mockImplementationOnce(() => formatPortFile(port))
    read.mockImplementationOnce(() => formatPortFile(port, 'd'.repeat(64)))
    try {
      await expect(call(portFile)).rejects.toThrow(
        `Coordinator at 127.0.0.1:${port} (port file ${portFile}) refused the request`,
      )
    } finally {
      read.mockRestore()
    }
  })

  it('reports a refused token whose port file then disappears', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const port = await serve('OTHER', 'c'.repeat(64))
    writeFileSync(portFile, formatPortFile(port))
    const read = spyOn(fs, 'readFileSync')
    read.mockImplementationOnce(() => {
      const text = formatPortFile(port)
      unlinkSync(portFile)
      return text
    })
    try {
      await expect(call(portFile)).rejects.toThrow(
        `Coordinator at 127.0.0.1:${port} (port file ${portFile}) refused the request`,
      )
    } finally {
      read.mockRestore()
    }
  })

  it('reports a port file that cannot be read', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    writeFileSync(portFile, '1234')
    const read = spyOn(fs, 'readFileSync').mockImplementation(() => {
      throw 'EACCES'
    })
    try {
      await expect(call(portFile)).rejects.toThrow('EACCES')
    } finally {
      read.mockRestore()
    }
  })

  it('gives up on a coordinator that accepts the request and never answers', async () => {
    const dir = tmp()
    const portFile = join(dir, 'coordinator.port')
    const server = createServer(() => {})
    servers.push(server)
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const port = (server.address() as { port: number }).port
    writeFileSync(portFile, formatPortFile(port))
    setCoordinatorResponseTimeoutForTesting(50)

    await expect(call(portFile)).rejects.toThrow(
      `Coordinator at 127.0.0.1:${port} (port file ${portFile}) sent no response for 0.05s.`,
    )
  })
})
