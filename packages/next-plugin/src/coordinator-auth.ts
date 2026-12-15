import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'

import { COORDINATOR_TOKEN_HEADER } from './coordinator-port'

/**
 * The secret a coordinator writes to its port file, next to its port, and
 * every request must carry. Only the build's own loaders read that file.
 */
export function createCoordinatorToken(): string {
  return randomBytes(32).toString('hex')
}

/** Whether `value` is `token`, compared in constant time. */
export function isCoordinatorToken(
  value: string | string[] | undefined,
  token: string,
): boolean {
  if (typeof value !== 'string') return false
  const given = Buffer.from(value)
  const expected = Buffer.from(token)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

function isLocalHost(
  host: string | undefined,
  port: number | undefined,
): boolean {
  const name = host?.toLowerCase()
  return name === `127.0.0.1:${port}` || name === `localhost:${port}`
}

function isJson(contentType: string | undefined): boolean {
  return /^application\/json\s*(?:;|$)/i.test(contentType ?? '')
}

/**
 * Why the coordinator refuses `req`, or `undefined` when it is one of the
 * build's own loaders. Only loaders talk to it: a browser marks a request
 * from a web page with `Origin`, a page reaching it through a name that
 * resolves to this machine shows that name in `Host`, and neither a page nor
 * another local process knows the token. POST bodies must be JSON, which a
 * page cannot send without a CORS preflight.
 */
export function coordinatorRequestRejection(
  req: IncomingMessage,
  token: string,
): string | undefined {
  const { headers } = req
  if (headers.origin !== undefined) return 'cross-origin request'
  if (!isLocalHost(headers.host, req.socket.localPort))
    return 'unexpected Host header'
  if (!isCoordinatorToken(headers[COORDINATOR_TOKEN_HEADER], token))
    return 'missing or wrong coordinator token'
  if (req.method === 'POST' && !isJson(headers['content-type']))
    return 'request body is not application/json'
  return undefined
}
