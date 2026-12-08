import { type FSWatcher, watch } from 'node:fs'
import { relative, resolve, sep } from 'node:path'

import { isSourceFile } from './import-graph'

/**
 * Watch `roots` for source files that come, go or move, leaving out content
 * changes, `node_modules` and dot directories, and hand their paths over in
 * batches. A bundler's own watcher sees only the files a compilation depends
 * on; a file nothing imports yet changes what a fresh start plans all the
 * same. Returns the function that stops watching.
 */
export function watchSourceFiles(
  roots: readonly string[],
  onChange: (paths: ReadonlySet<string>) => void,
  delay = 20,
): () => void {
  const watchers: FSWatcher[] = []
  let pending = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    timer = undefined
    const paths = pending
    pending = new Set()
    onChange(paths)
  }
  for (const root of roots) {
    let watcher: FSWatcher
    try {
      watcher = watch(root, { recursive: true }, (event, name) => {
        if (event !== 'rename' || !name) return
        const path = resolve(root, name.toString())
        if (
          !isSourceFile(path) ||
          relative(root, path)
            .split(sep)
            .some((part) => part === 'node_modules' || part.startsWith('.'))
        )
          return
        pending.add(path)
        timer ??= setTimeout(flush, delay)
      })
    } catch {
      // A root that cannot be watched holds nothing to plan
      continue
    }
    watcher.on('error', () => watcher.close())
    watcher.unref()
    watchers.push(watcher)
  }
  return () => {
    if (timer) clearTimeout(timer)
    timer = undefined
    for (const watcher of watchers) watcher.close()
  }
}
