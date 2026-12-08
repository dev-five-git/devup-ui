import { resolve } from 'node:path'

import { readSource } from '@devup-ui/plugin-utils'
import type { Compiler } from 'webpack'

type WatchOptions = NonNullable<Compiler['watching']>['watchOptions']

/**
 * The options webpack's own watcher watches `compiler`'s files with, or
 * `undefined` when it does not watch them or another one does: a wrapping
 * watcher (`WatchIgnorePlugin`'s) may leave changes unreported.
 */
export function watcherOptions(
  compiler: Pick<Compiler, 'watchFileSystem' | 'watching'>,
): WatchOptions | undefined {
  if (compiler.watchFileSystem?.constructor.name === 'NodeWatchFileSystem')
    return compiler.watching?.watchOptions
}

/**
 * Whether webpack's watcher leaves `path` out, by its `ignored` option, or
 * `undefined` for an option this cannot tell: the watcher matches a regular
 * expression against the path written with `/`.
 */
export function watcherIgnores(
  ignored: WatchOptions['ignored'],
): ((path: string) => boolean) | undefined {
  if (ignored === undefined) return () => false
  if (ignored instanceof RegExp)
    return (path) => ignored.test(path.replaceAll('\\', '/'))
}

/**
 * The code of the files in `read` that webpack's watcher watches as `files`,
 * leaving out what `ignores` tells and any file named otherwise than
 * resolved: those it reports under another name.
 */
export function watchedCode(
  read: ReadonlyMap<string, string>,
  files: Iterable<string>,
  ignores: (path: string) => boolean,
): Map<string, string> {
  const kept = new Map<string, string>()
  for (const file of files) {
    const code = read.get(file)
    if (code !== undefined && resolve(file) === file && !ignores(file))
      kept.set(file, code)
  }
  return kept
}

/**
 * The code a compiler's reservations read, read again only once webpack's
 * watcher reports the file modified or removed (`compiler.modifiedFiles`,
 * `compiler.removedFiles`). Code is kept only of the files the compilation
 * that ended last depends on (its `fileDependencies`), which the watcher
 * watches from then on: it reports every write after the time the run of
 * that compilation started, before the reservation read them. Every other
 * file is read from disk, as is every file once the change set is unknown.
 */
export function createWatchedSources(
  /** How a file is read from disk */
  readFile: (path: string) => string = readSource,
) {
  /** What the watcher reports unchanged since it was read, by absolute path */
  let kept = new Map<string, string>()
  /** What the reservations read since the watch run started */
  let read = new Map<string, string>()
  /** Whether a watch run started since the last compilation ended */
  let running = false
  return {
    /** The code of `path` as it is now */
    read(path: string): string {
      const key = resolve(path)
      const code = kept.get(key) ?? readFile(key)
      read.set(key, code)
      return code
    },
    /** A watch run starts, and webpack's watcher reported these files */
    changed(
      modified: ReadonlySet<string> | undefined,
      removed: ReadonlySet<string> | undefined,
    ) {
      running = true
      read = new Map()
      if (!modified || !removed) kept = new Map()
      else
        for (const path of [...modified, ...removed]) kept.delete(resolve(path))
    },
    /** Read every file from disk again */
    forget() {
      kept = new Map()
    },
    /**
     * A compilation ended, and webpack's watcher watches `files` from now on
     * with `options`; nothing is kept when they are not known
     */
    watched(files: Iterable<string>, options: WatchOptions | undefined) {
      const ignores =
        running && options ? watcherIgnores(options.ignored) : undefined
      running = false
      kept = ignores ? watchedCode(read, files, ignores) : new Map()
      read = new Map()
    },
  }
}
