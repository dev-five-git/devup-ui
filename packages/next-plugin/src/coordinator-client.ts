import { type BigIntStats, existsSync, readFileSync, statSync } from 'node:fs'
import { Agent, request } from 'node:http'
import { gunzipSync } from 'node:zlib'

import {
  COORDINATOR_TOKEN_HEADER,
  isConnectionError,
  missingPortFileError,
  parsePortFile,
  unreachableCoordinatorError,
} from './coordinator-port'
import {
  MAX_SNAPSHOT_BYTES,
  sourceHash,
  type WorkerOutput,
} from './worker-prewarm'

/**
 * How long a request may go without any response from the coordinator. The
 * coordinator holds `/css` until extraction settles (at most its own
 * `maxWaitMs` per wait, 60s by default), so this is far above any wait it
 * means to make: only a coordinator that accepted the connection and then
 * stopped answering reaches it.
 */
const DEFAULT_RESPONSE_TIMEOUT_MS = 300_000
const PORT_FILE_RETRIES = 20
const PORT_FILE_RETRY_MS = 50

let responseTimeoutMs = DEFAULT_RESPONSE_TIMEOUT_MS
const keepAliveAgent = new Agent({ keepAlive: true })
/** Where a coordinator listens and the token its requests carry. */
interface CoordinatorTarget {
  port: number
  token: string
  stamp?: BigIntStats
}

// Retain at most one project's snapshot even in a long-lived loader worker.
let snapshot:
  | { target: CoordinatorTarget; entries: Promise<Map<string, WorkerOutput>> }
  | undefined

/**
 * What each port file named when last read, so each app keeps its own. Only
 * this cache holds the token: it never enters loader options or output.
 */
const cachedPorts = new Map<string, CoordinatorTarget>()

export interface CoordinatorCall {
  path: string
  method: 'GET' | 'POST'
  body?: string
}

export interface CoordinatorReply {
  statusCode: number
  body: string
}

type ReplyCallback = (error: Error | null, reply?: CoordinatorReply) => void

function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port > 0 && port < 65536
}

/**
 * The coordinator `portFile` names, or `undefined` while it names none:
 * missing, or not completely written yet.
 */
function readPort(
  portFile: string,
  fresh = false,
): CoordinatorTarget | undefined {
  const cached = cachedPorts.get(portFile)
  let stamp: BigIntStats | undefined
  if (fresh) {
    // A loader hit has no HTTP round trip to notice restarts. Observe
    // replacements and in-place writes without reopening the port file.
    stamp = statSync(portFile, { bigint: true })
    const previous = cached?.stamp
    if (
      previous &&
      previous.dev === stamp.dev &&
      previous.ino === stamp.ino &&
      previous.ctimeNs === stamp.ctimeNs &&
      previous.mtimeNs === stamp.mtimeNs &&
      previous.size === stamp.size
    )
      return cached
  } else {
    if (cached !== undefined) return cached
    if (!existsSync(portFile)) return undefined
  }
  cachedPorts.delete(portFile)
  const { port, token } = parsePortFile(readFileSync(portFile, 'utf-8'))
  if (!isValidPort(port) || token === undefined) return undefined
  const target = { port, token, stamp }
  cachedPorts.set(portFile, target)
  return target
}

// Concurrent modules share a single authenticated read per worker. This is
// optional: a missing, failed or older endpoint falls back to POST /extract.
function loadSnapshot(
  portFile: string,
  target: CoordinatorTarget,
): Promise<Map<string, WorkerOutput>> {
  return new Promise((done) => {
    send(portFile, target, { path: '/prewarm', method: 'GET' }, (_, reply) => {
      if (reply?.statusCode === 200) {
        try {
          // The coordinator may have restarted while this request was in flight.
          const current = parsePortFile(readFileSync(portFile, 'utf-8'))
          if (current.port === target.port && current.token === target.token) {
            done(new Map<string, WorkerOutput>(JSON.parse(reply.body)))
            return
          }
        } catch {
          // A malformed response cannot be a cache hit.
        }
      }
      done(new Map())
    })
  })
}

// Simultaneous loader calls check the port once, after the callers have
// queued. The next turn always checks again, even during a pending download.
const checks = new Map<string, Promise<CoordinatorTarget | undefined>>()
function currentTarget(
  portFile: string,
): Promise<CoordinatorTarget | undefined> {
  const pending = checks.get(portFile)
  if (pending) return pending
  const check = Promise.resolve().then(() => {
    checks.delete(portFile)
    try {
      return readPort(portFile, true)
    } catch {
      cachedPorts.delete(portFile)
      return undefined
    }
  })
  checks.set(portFile, check)
  return check
}

export async function prewarmedOutput(
  portFile: string,
  filename: string,
  source: string,
): Promise<WorkerOutput | undefined> {
  const target = await currentTarget(portFile)
  if (!target) return undefined
  if (snapshot?.target !== target) {
    snapshot = { target, entries: loadSnapshot(portFile, target) }
  }
  const output = (await snapshot.entries).get(filename)
  if (
    !output ||
    typeof output.code !== 'string' ||
    (output.dependencies !== undefined &&
      (!Array.isArray(output.dependencies) ||
        !output.dependencies.every((dep) => typeof dep === 'string')))
  )
    return undefined
  return output.hash === sourceHash(source) ? output : undefined
}

function invalidPortFileError(portFile: string): Error {
  return new Error(
    `Coordinator port file ${portFile} names no valid port and token. ` +
      'Restart the dev server or build so the coordinator writes it again.',
  )
}

function refusedError(portFile: string, port: number, body: string): Error {
  return new Error(
    `Coordinator at 127.0.0.1:${port} (port file ${portFile}) refused the request: ${body}. ` +
      'Another process may have replaced the coordinator: restart the dev server or build.',
  )
}

function noResponseError(portFile: string, port: number): Error {
  return new Error(
    `Coordinator at 127.0.0.1:${port} (port file ${portFile}) sent no response for ${responseTimeoutMs / 1000}s. ` +
      'It is stuck or another process holds the port: restart the dev server or build.',
  )
}

/** Wait (about one second) for the port file to name a port. */
function waitForPort(
  portFile: string,
  retries: number,
  onPort: (target: CoordinatorTarget) => void,
  onError: (error: Error) => void,
): void {
  let port: CoordinatorTarget | undefined
  try {
    port = readPort(portFile)
  } catch (error) {
    onError(error instanceof Error ? error : new Error(String(error)))
    return
  }
  if (port !== undefined) {
    onPort(port)
    return
  }
  if (retries > 0) {
    setTimeout(
      () => waitForPort(portFile, retries - 1, onPort, onError),
      PORT_FILE_RETRY_MS,
    )
    return
  }
  onError(
    existsSync(portFile)
      ? invalidPortFileError(portFile)
      : missingPortFileError(portFile),
  )
}

function send(
  portFile: string,
  { port, token }: CoordinatorTarget,
  call: CoordinatorCall,
  callback: ReplyCallback,
): void {
  let settled = false
  const settle: ReplyCallback = (error, reply) => {
    if (settled) return
    settled = true
    callback(error, reply)
  }
  const req = request(
    {
      hostname: '127.0.0.1',
      port,
      path: call.path,
      method: call.method,
      headers:
        call.body === undefined
          ? { [COORDINATOR_TOKEN_HEADER]: token }
          : {
              [COORDINATOR_TOKEN_HEADER]: token,
              'Content-Type': 'application/json',
            },
      agent: keepAliveAgent,
      timeout:
        call.path === '/prewarm'
          ? Math.min(3000, responseTimeoutMs)
          : responseTimeoutMs,
    },
    (res) => {
      const chunks: Buffer[] = []
      res.on('error', settle)
      // Bound the wire representation as well as gunzip's output. A bad
      // or older endpoint must not buffer an unlimited body in each worker.
      let received = 0
      res.on('data', (chunk: Buffer) => {
        if (call.path === '/prewarm') {
          received += chunk.length
          if (received > MAX_SNAPSHOT_BYTES) {
            res.destroy()
            settle(new Error('Oversized coordinator snapshot'))
            return
          }
        }
        chunks.push(chunk)
      })
      res.on('end', () => {
        let bytes = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks)
        if (
          call.path === '/prewarm' &&
          res.headers['content-encoding'] === 'gzip'
        ) {
          try {
            bytes = gunzipSync(bytes, { maxOutputLength: MAX_SNAPSHOT_BYTES })
          } catch {
            settle(new Error('Invalid coordinator snapshot'))
            return
          }
        }
        settle(null, {
          statusCode: res.statusCode ?? 0,
          body: bytes.toString('utf-8'),
        })
      })
    },
  )
  req.on('timeout', () => req.destroy(noResponseError(portFile, port)))
  req.on('error', (error) => settle(error))
  req.end(call.body)
}

/**
 * Whether a call went to a coordinator that is gone: the port refused the
 * connection, or the coordinator there refused the token (one that took the
 * same port after a restart).
 */
function isStale(error: Error | null, reply?: CoordinatorReply): boolean {
  return error === null ? reply!.statusCode === 403 : isConnectionError(error)
}

/**
 * Call the coordinator that `portFile` names.
 *
 * A port that refuses the connection, or a coordinator that refuses the
 * token, is forgotten and the file read again: a coordinator that restarted
 * publishes a new port and token, and the call is sent there once. A port
 * that still does not answer, a token still refused, a port file that never
 * names a port, and a coordinator that stops answering mid-request are errors
 * that say which coordinator and how to recover.
 */
export function callCoordinator(
  portFile: string,
  call: CoordinatorCall,
  callback: ReplyCallback,
): void {
  waitForPort(
    portFile,
    PORT_FILE_RETRIES,
    (target) => {
      send(portFile, target, call, (error, reply) => {
        if (!isStale(error, reply)) {
          callback(error, reply)
          return
        }
        cachedPorts.delete(portFile)
        const fail = (
          port: number,
          cause: Error | null,
          refused?: CoordinatorReply,
        ) => {
          cachedPorts.delete(portFile)
          callback(
            cause === null
              ? refusedError(portFile, port, refused!.body)
              : unreachableCoordinatorError(portFile, cause),
          )
        }
        waitForPort(
          portFile,
          PORT_FILE_RETRIES,
          (next) => {
            // A pooled connection can reset while the same coordinator is
            // still healthy. Only a read is safe to replay in that case.
            const retryRead =
              call.method === 'GET' &&
              (error as NodeJS.ErrnoException | null)?.code === 'ECONNRESET'
            if (
              next.port === target.port &&
              next.token === target.token &&
              !retryRead
            ) {
              fail(target.port, error, reply)
              return
            }
            send(portFile, next, call, (retryError, retryReply) => {
              if (isStale(retryError, retryReply)) {
                fail(next.port, retryError, retryReply)
                return
              }
              callback(retryError, retryReply)
            })
          },
          () => fail(target.port, error, reply),
        )
      })
    },
    (error) => callback(error),
  )
}

/** @internal Forget cached ports and restore the default timeout. */
export function resetCoordinatorClient(): void {
  snapshot = undefined
  cachedPorts.clear()
  responseTimeoutMs = DEFAULT_RESPONSE_TIMEOUT_MS
}

/** @internal Shorten the response timeout for tests. */
export function setCoordinatorResponseTimeoutForTesting(ms: number): void {
  responseTimeoutMs = ms
}
