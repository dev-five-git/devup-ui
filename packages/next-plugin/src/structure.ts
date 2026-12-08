import { createHash } from 'node:crypto'
import {
  type Dirent,
  type FSWatcher,
  readdirSync,
  readFileSync,
  statSync,
  watch,
} from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

import { isSourceFile, parseImports } from '@devup-ui/plugin-utils'

/**
 * What a fresh `next dev` makes of the import graph before any loader runs:
 * the canonical map, the file numbers and the shared class slots. Only the
 * map is kept here; the engine holds the rest.
 */
export interface StructurePlan {
  /** The single-importer collapse map the engine now holds */
  canonicalMap: Record<string, string>
  /**
   * The code of each file the plan read (the graph's sources and MDX
   * documents), by the name it is extracted under
   */
  sources: Map<string, string>
  /** The files the routes compile, by the name they are extracted under */
  compiled: Set<string>
  /** The files gone since the last plan whose styles the plan dropped */
  removed: string[]
}

export interface StructureOptions {
  /** The directory the import graph is made of: watched for files coming and going */
  root: string
  /** Directories below the root whose changes are the plugin's own */
  ignore: string[]
  /** Where the files each loader depends on to run again live */
  stampDir: string
  /** The plan the setup made */
  initial: StructurePlan
  /** Plan again, as the setup of a fresh start does */
  plan(): StructurePlan
  /** Reserve the class slots of every file again, as a fresh start does */
  reserve(): void
  /** What of a file's code the plan reads: its imports and the packages it names */
  signature(filename: string, code: string): string
}

/**
 * What the plan reads of a file's code: what it imports, and which of
 * `needles` it names (the file numbering and the class-slot reservation
 * take a file that names one). The graph cannot read MDX: of a document, only
 * the names count.
 */
export function sourceSignature(
  needles: readonly string[],
): (filename: string, code: string) => string {
  return (filename, code) =>
    JSON.stringify([
      mdxRegex.test(filename)
        ? []
        : parseImports(filename, code)
            .map(({ kind, specifier }) => `${kind}:${specifier}`)
            .sort(),
      needles.map((needle) => code.includes(needle)),
    ])
}

/**
 * The files whose extraction a new canonical map changes: those that collapse
 * into another bucket than before, and the bucket roots that gain their first
 * member or lose their last (their stylesheet stops or starts being theirs
 * alone, which changes how they import it).
 */
export function affectedFiles(
  before: Record<string, string>,
  after: Record<string, string>,
): Set<string> {
  const affected = new Set<string>()
  for (const file of new Set([...Object.keys(before), ...Object.keys(after)]))
    if (before[file] !== after[file]) affected.add(file)
  const roots = (map: Record<string, string>) =>
    new Set(Object.values(map).filter((bucket) => bucket !== '@global'))
  const was = roots(before)
  const is = roots(after)
  for (const bucket of new Set([...was, ...is]))
    if (was.has(bucket) !== is.has(bucket)) affected.add(bucket)
  return affected
}

/**
 * The file the loader of `filename` depends on, so that the coordinator can
 * make Turbopack run it again. It exists only once it was written.
 */
export function stampFile(stampDir: string, filename: string): string {
  return join(
    stampDir,
    `${createHash('sha256').update(filename).digest('hex').slice(0, 16)}.stamp`,
  )
}

/** Whether `path` is `directory` or lies in it */
function within(path: string, directory: string): boolean {
  return path === directory || path.startsWith(directory + sep)
}

/** Whether the import graph reads below `root` at `path` (see `listSourceFiles`) */
function graphPath(root: string, path: string): boolean {
  if (!within(path, root)) return false
  return relative(root, path)
    .split(sep)
    .every((part) => part !== 'node_modules' && !part.startsWith('.'))
}

const mdxRegex = /\.mdx$/i

/** Whether the plan reads a file at `path`: a graph source or an MDX document */
function planned(path: string): boolean {
  return isSourceFile(path) || mdxRegex.test(path)
}

/**
 * Keeps the plan the coordinator extracts under equal to the plan a fresh
 * start makes of the same sources. The plan is made again whenever what it
 * reads changes: a file added, deleted or renamed, or what a file imports or
 * names. When a file no loader extracts changes otherwise, the class slots
 * are reserved again, as a fresh start reserves them.
 */
export interface StructureTracker {
  /** The canonical map the engine holds */
  readonly canonicalMap: Record<string, string>
  /**
   * Before a loader's `code` of `filename` is extracted: plan again when the
   * plan read something else of it. Returns the files whose extraction
   * changed, or `undefined` when it did not plan again.
   */
  check(filename: string, code: string): Set<string> | undefined
  /**
   * Files changed on disk, each with whether it came, went or moved (or only
   * changed). Returns the files whose extraction changed, or
   * `undefined` when it did not plan again.
   */
  changed(paths: ReadonlyMap<string, boolean>): Set<string> | undefined
  /** A loader extracted `filename`, so its changes reach `check` */
  extracted(filename: string): void
}

export function createStructureTracker(
  options: Pick<
    StructureOptions,
    'initial' | 'plan' | 'reserve' | 'signature' | 'root'
  >,
): StructureTracker {
  let plan = options.initial
  const root = resolve(options.root)
  // The signature of the last code seen of each file
  const signatures = new Map<string, readonly [string, string]>()
  const extracted = new Set<string>()
  const signature = (filename: string, code: string) => {
    const known = signatures.get(filename)
    if (known?.[0] === code) return known[1]
    const value = options.signature(filename, code)
    signatures.set(filename, [code, value])
    return value
  }
  const toFilename = (path: string) =>
    relative(process.cwd(), path).replaceAll('\\', '/')
  const replan = () => {
    const before = plan.canonicalMap
    plan = options.plan()
    for (const file of plan.removed) extracted.delete(file)
    return affectedFiles(before, plan.canonicalMap)
  }
  /**
   * Whether the plan read what `code` holds of `filename`; then `code` is
   * what it read, as a plan made now would have
   */
  const same = (filename: string, code: string) => {
    const source = plan.sources.get(filename)
    if (source === undefined) return false
    if (source === code) return true
    if (signature(filename, source) !== signature(filename, code)) return false
    plan.sources.set(filename, code)
    return true
  }
  return {
    get canonicalMap() {
      return plan.canonicalMap
    },
    check(filename, code) {
      // A compiled MDX document reaches the loader as JavaScript: the
      // watcher reads the document itself
      if (!isSourceFile(filename) || !graphPath(root, resolve(filename)))
        return undefined
      if (same(filename, code)) return undefined
      return replan()
    },
    changed(paths) {
      let structural = false
      let reserve = false
      for (const [path, moved] of paths) {
        if (!graphPath(root, path)) continue
        const filename = toFilename(path)
        let code: string | undefined
        try {
          if (statSync(path).isDirectory()) {
            // Moved here, it may hold files the plan never read. A directory
            // whose files change is reported changed itself on some systems.
            structural ||= moved
            continue
          }
          if (!planned(path)) continue
          // Its loader reports the change through `check`
          if (
            plan.sources.has(filename) &&
            extracted.has(filename) &&
            plan.compiled.has(filename)
          )
            continue
          code = readFileSync(path, 'utf-8')
        } catch {
          // Gone: a file the plan read, or a directory holding some
          structural ||= [...plan.sources.keys()].some((name) =>
            within(resolve(name), path),
          )
          continue
        }
        if (!plan.sources.has(filename)) {
          structural = true
          continue
        }
        const before = plan.sources.get(filename)
        if (!same(filename, code)) structural = true
        else if (before !== code && !mdxRegex.test(path)) reserve = true
      }
      if (structural) return replan()
      if (reserve) options.reserve()
      return undefined
    },
    extracted(filename) {
      extracted.add(filename)
    },
  }
}

/**
 * Watch `root` for files coming, going and changing, outside `ignore`,
 * handing them over in batches. Each directory at the top of the root is
 * watched on its own, leaving out the ones the graph skips: a recursive watch
 * of the root would watch `node_modules` and `.next` as well on Linux.
 */
export function watchSources(
  root: string,
  ignore: string[],
  onChange: (paths: Map<string, boolean>) => void,
): () => void {
  const watchers = new Map<string, FSWatcher>()
  let pending = new Map<string, boolean>()
  let timer: NodeJS.Timeout | undefined
  const flush = () => {
    timer = undefined
    const paths = pending
    pending = new Map()
    onChange(paths)
  }
  const skipped = (path: string) =>
    !graphPath(root, path) ||
    ignore.some((directory) => within(path, resolve(directory)))
  const add = (directory: string, recursive: boolean) => {
    if (watchers.has(directory)) return
    let watcher: FSWatcher
    try {
      watcher = watch(directory, { recursive }, (event, name) => {
        if (name === null) return
        const path = resolve(directory, name.toString())
        if (skipped(path)) return
        // A directory made at the top of the root is watched from now on
        if (!recursive && isDirectory(path)) add(path, true)
        pending.set(path, pending.get(path) === true || event === 'rename')
        timer ??= setTimeout(flush, 20)
      })
    } catch {
      // A directory gone before it was watched holds nothing to plan
      return
    }
    watcher.on('error', () => {
      watcher.close()
      watchers.delete(directory)
    })
    watcher.unref()
    watchers.set(directory, watcher)
  }
  add(root, false)
  let entries: Dirent[] = []
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    // An unreadable root plans nothing either
  }
  for (const entry of entries) {
    const path = resolve(root, entry.name)
    if (entry.isDirectory() && !skipped(path)) add(path, true)
  }
  return () => {
    if (timer) clearTimeout(timer)
    for (const watcher of watchers.values()) watcher.close()
    watchers.clear()
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}
