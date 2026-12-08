import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

import { importedSpecifiers } from './import-graph'
import { activeSourceCache } from './source-cache'

/**
 * How long ago a file must have been written before its stamp vouches for
 * its code: longer than any file system's timestamp step (FAT's is 2 s). A
 * write within the step its last write fell in leaves the timestamps as they
 * were, so a file written this recently may change under an equal stamp.
 */
export const SETTLED_MS = 3000

interface KeptSource {
  readonly stamp: string
  readonly code: string
  /** Whether the file was last written long enough before it was read */
  readonly settled: boolean
  /** What `importedSpecifiers` found in `code`, by the name it parsed */
  specifiers?: { readonly filename: string; readonly list: readonly string[] }
}

/**
 * The sources a dev server's or a watch build's reservations read, kept
 * from one reservation to the next. A file is read from disk again once its
 * stamp (modification and change time, size) differs from when it was read,
 * once a watcher reports it (`forget`), or when it had been written so
 * recently before it was read that a later write may leave its stamp as it
 * was. The stamp is checked on every read, so a write the watcher misses, an
 * ignored path or a file outside the watched roots is read again all the
 * same.
 */
export function createKeptSources(now: () => number = Date.now) {
  let kept = new Map<string, KeptSource>()
  /** The files read since `sweep` last ran */
  let used = new Set<string>()
  return {
    /** The code of `path` as it is now, as `readSource` gives it */
    read(path: string): string {
      const key = resolve(path)
      used.add(key)
      const checked = now()
      let stamp: string
      let written: number
      try {
        const stats = statSync(key, { bigint: true })
        stamp = `${stats.mtimeNs}:${stats.ctimeNs}:${stats.size}`
        written = Number(
          (stats.mtimeNs > stats.ctimeNs ? stats.mtimeNs : stats.ctimeNs) /
            1_000_000n,
        )
      } catch {
        // Gone: the read reports why
        kept.delete(key)
        return readFileSync(key, 'utf-8')
      }
      const active = activeSourceCache()
      const held = active?.get(key)
      if (held?.stamp === stamp) return held.code
      const cached = kept.get(key)
      let code: string
      if (cached?.settled && cached.stamp === stamp) code = cached.code
      else {
        code = readFileSync(key, 'utf-8')
        // Read after the stamp: a write in between changes the next stamp
        kept.set(key, {
          stamp,
          code,
          // A file system whose clock runs ahead never vouches for its stamps
          settled: checked - written > SETTLED_MS,
        })
      }
      active?.set(key, { stamp, code })
      return code
    },
    /** `importedSpecifiers`, parsed again only once the code changes */
    importedSpecifiers(filename: string, code: string): readonly string[] {
      const cached = kept.get(resolve(filename))
      const memo = cached?.specifiers
      if (cached?.code === code && memo?.filename === filename) return memo.list
      const list = importedSpecifiers(filename, code)
      if (cached?.code === code) cached.specifiers = { filename, list }
      return list
    },
    /** Read `path` from disk again, or every file without one */
    forget(path?: string) {
      if (path === undefined) kept = new Map()
      else kept.delete(resolve(path))
    },
    /** Keep only the files read since the last sweep */
    sweep() {
      for (const key of kept.keys()) if (!used.has(key)) kept.delete(key)
      used = new Set()
    },
  }
}
