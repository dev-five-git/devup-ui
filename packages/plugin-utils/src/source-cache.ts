import {
  type BigIntStats,
  closeSync,
  fstatSync,
  openSync,
  readFileSync,
  statSync,
} from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'

interface CachedSource {
  readonly stamp: string
  readonly code: string
}

/** The sources one build has read, by absolute path */
export type SourceCache = Map<string, CachedSource>

declare global {
  var __devupSourceCache: SourceCache | undefined
  var __devupSourceStamps: Map<string, string> | undefined
}

function keepStamp(path: string, stats: BigIntStats): string {
  const stamp = `${stats.mtimeNs}:${stats.ctimeNs}:${stats.size}`
  if (stats.isFile()) globalThis.__devupSourceStamps?.set(path, stamp)
  return stamp
}

/**
 * Changes whenever the file is written; `undefined` once it is gone. A
 * missing file is the common miss, so it is answered without an error made
 * and caught for it.
 */
export function fileStamp(path: string): string | undefined {
  const stamps = globalThis.__devupSourceStamps
  const cached = stamps?.get(path)
  if (cached !== undefined) return cached
  try {
    const stats = statSync(path, { bigint: true, throwIfNoEntry: false })
    if (!stats) return undefined
    return keepStamp(path, stats)
  } catch {
    return undefined
  }
}

/** Only regular files successfully checked in the current synchronous pass. */
export function isSnapshotFile(path: string): boolean {
  return globalThis.__devupSourceStamps?.has(path) === true
}

/** Identity for caches that must expire after a single synchronous pass. */
export function activeSourceSnapshot(): object | undefined {
  return globalThis.__devupSourceStamps
}

/**
 * Run `run` with `cache` holding the sources it reads through `readSource`,
 * so the passes of one build that run before the bundler (the import graph,
 * the class-slot reservation, the prewarm; in Next once per compiler) read
 * each file from disk once. Only a one-shot build passes one cache to several
 * runs: in watch mode each run starts from a fresh one, as without it. A run
 * inside another uses the outer cache. The plugins and their loaders load
 * separate copies of this module, so the active cache lives on `globalThis`.
 *
 * A synchronous production pass can take a snapshot of file stamps. It
 * rechecks each path on first use, even if it reuses the source cache from
 * an earlier pass. Watchers and callers that edit sources keep live reads.
 */
export function withSourceCache<T>(
  run: () => T,
  cache: SourceCache,
  { snapshot = false }: { snapshot?: boolean } = {},
): T {
  const outer = globalThis.__devupSourceCache
  if (outer) return run()
  globalThis.__devupSourceCache = cache
  if (snapshot) globalThis.__devupSourceStamps = new Map()
  try {
    return run()
  } finally {
    globalThis.__devupSourceCache = outer
    if (snapshot) globalThis.__devupSourceStamps = undefined
  }
}

/** The cache of the `withSourceCache` run in progress, if any. */
export function activeSourceCache(): SourceCache | undefined {
  return globalThis.__devupSourceCache
}

/**
 * The UTF-8 text of `path`. Inside `withSourceCache` it is read from disk
 * again only once the file changes: checking its stamp costs a fraction of
 * reading it.
 */
export function readSource(path: string): string {
  const cache = activeSourceCache()
  if (cache === undefined) return readFileSync(path, 'utf-8')
  const key = resolve(path)
  if (!cache.has(key) && !isSnapshotFile(key)) {
    const source = readStamped(key)
    if (source) {
      cache.set(key, source)
      return source.code
    }
  }
  const stamp = fileStamp(key)
  if (stamp === undefined) {
    // Gone: the read reports why, as it would without the cache
    cache.delete(key)
    return readFileSync(key, 'utf-8')
  }
  const cached = cache.get(key)
  if (cached?.stamp === stamp) return cached.code
  const code = readFileSync(key, 'utf-8')
  cache.set(key, { stamp, code })
  return code
}

/**
 * The stamp and text of a file, looked up by its path once for both, as a
 * lookup costs about as much as the read; `undefined` when it cannot be read.
 */
function readStamped(path: string): CachedSource | undefined {
  let file: number | undefined
  try {
    file = openSync(path, 'r')
    const stamp = keepStamp(path, fstatSync(file, { bigint: true }))
    return { stamp, code: readFileSync(file, 'utf-8') }
  } catch {
    return undefined
  } finally {
    if (file !== undefined) closeSync(file)
  }
}

/** What `fileStamp` gives, read without blocking; `undefined` once it is gone. */
async function fileStampAsync(path: string): Promise<string | undefined> {
  try {
    const { mtimeNs, ctimeNs, size } = await stat(path, { bigint: true })
    return `${mtimeNs}:${ctimeNs}:${size}`
  } catch {
    return undefined
  }
}

/** Put one file in `cache` as `readSource` would, without blocking. */
async function prefetchSource(path: string, cache: SourceCache): Promise<void> {
  const key = resolve(path)
  const stamp = await fileStampAsync(key)
  if (stamp === undefined) return
  try {
    cache.set(key, { stamp, code: await readFile(key, 'utf-8') })
  } catch {
    // `readSource` reads it again and reports why it cannot
  }
}

/**
 * Read `paths` into `cache` without blocking, several at once, so the passes
 * that later run on it with `withSourceCache` find them there instead of
 * reading them one after another. A file written after it was read here has
 * another stamp, so `readSource` reads it again: what those passes see is
 * what they would read without this.
 */
export async function prefetchSources(
  paths: readonly string[],
  cache: SourceCache,
): Promise<void> {
  await Promise.all(paths.map((path) => prefetchSource(path, cache)))
}
