import {
  type Dirent,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path'

import { PackageManifestShapeError } from './package-manifest'
import {
  activeSourceCache,
  activeSourceSnapshot,
  fileStamp,
  isSnapshotFile,
  prefetchSources,
  readSource,
  type SourceCache,
} from './source-cache'
import {
  SOURCE_EXTENSIONS,
  SOURCE_FILE_REGEX,
  sourceFileCandidates,
} from './source-extensions'
import { decodeStringLiteral } from './string-literal'

/**
 * How map keys (and bucket-root values) are stringified.
 * - `cwd-relative` (default): POSIX path relative to `cwd` — matches plugins
 *   that pass a cwd-relative filename to `codeExtract` (e.g. next-plugin).
 * - `absolute`: POSIX absolute path — matches plugins that pass the absolute
 *   module id to `codeExtract` (e.g. vite-plugin). Using the wrong mode makes
 *   the engine's bucket lookup miss, silently disabling collapse/hoisting.
 */
export type GraphKeyMode = 'cwd-relative' | 'absolute'

function makeToKey(cwd: string, keyBy: GraphKeyMode): (file: string) => string {
  const keys = new Map<string, string>()
  return (file) => {
    let key = keys.get(file)
    if (key === undefined) {
      key =
        keyBy === 'absolute'
          ? file.replaceAll('\\', '/')
          : toPosixRelative(cwd, file)
      keys.set(file, key)
    }
    return key
  }
}

export interface BuildCanonicalMapOptions {
  srcDir: string
  tsconfigPath?: string
  cwd: string
  hoistV?: number
  keyBy?: GraphKeyMode
  /** pre-built graph from `buildStaticImportGraph` to skip the file scan. */
  graph?: StaticImportGraph
}

interface ImportReference {
  kind: 'static' | 'dynamic'
  specifier: string
}

interface OxcParser {
  parseSync: (
    filename: string,
    source: string,
    options?: Record<string, unknown>,
  ) => unknown
}

interface PathAlias {
  prefix: string
  suffix: string
  targets: string[]
}

interface ResolveContext {
  aliases: PathAlias[]
  aliasBaseDir: string
  files: Set<string>
  isFile: (path: string) => boolean
  /**
   * The file each import target named so far, or `undefined` for none: the
   * files of one graph import the same modules, each looked up on disk once
   */
  resolved: Map<string, string | undefined>
}

/** The extensions an extensionless import is completed with, like a bundler. */
const jsExtensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs']
const sourceExtensions: readonly string[] = SOURCE_EXTENSIONS
const testFileRegex = /\.(?:test|spec)\.[mc]?[jt]sx?$/
const routeFileRegex =
  /(^|[\\/])(page|layout|template|default|loading|error|not-found|global-error)\.(tsx|ts|jsx|js)$/
const leafRouteFileRegex = /(^|[\\/])page\.(tsx|ts|jsx|js)$/
// Every App Router file Next compiles as part of a route tree: pages, route
// handlers, and each segment file, including the ones (parallel-route
// `default`, root `not-found`) no page sits below.
const appRouterFileRegex =
  /(^|\/)(page|route|layout|template|default|loading|error|not-found|forbidden|unauthorized|global-error|global-not-found)\.(tsx|ts|jsx|js)$/
// Every module in the Pages Router directory is a route, `_app`, `_document`
// and `_error` included.
const pagesRouterFileRegex = /^pages\/.+\.(tsx|ts|jsx|js)$/

/** Whether Next compiles this `srcDir`-relative file as a route entry. */
function isCompiledRouteEntry(relPath: string): boolean {
  return appRouterFileRegex.test(relPath) || pagesRouterFileRegex.test(relPath)
}

let cachedOxcParser: false | OxcParser | undefined

/**
 * The static import graph of every source file under `srcDir` — the shared
 * input of `buildCanonicalMap`, `computeFileRoutes` and `computeFileReach`.
 * Build it once with `buildStaticImportGraph` and pass it to each builder via
 * their optional `graph` field so a plugin enabling both collapse and atom
 * hoisting reads and parses every source file only ONCE per build.
 */
export interface StaticImportGraph {
  /** absolute paths, sorted by POSIX path relative to `srcDir`. */
  files: string[]
  fileSet: Set<string>
  /** file -> statically imported files (within `srcDir`). */
  staticImports: Map<string, Set<string>>
  /** file -> files statically importing it (within `srcDir`). */
  staticImporters: Map<string, Set<string>>
  /** files loaded via dynamic `import()` somewhere under `srcDir`. */
  dynamicTargets: Set<string>
  /**
   * file -> files it loads via dynamic `import()` (within `srcDir`). The
   * per-importer counterpart of `dynamicTargets`: reachability needs to know
   * WHICH file lazy-loads what, otherwise a dynamic target whose only importer
   * is itself unreachable would be treated as compiled.
   */
  dynamicImports: Map<string, Set<string>>
  /**
   * file -> bare runtime import specifiers that resolve outside `srcDir`.
   * Bundler plugins use this to prewarm explicitly included package entries
   * (for example `@devup-ui/reset-css`) before their first CSS snapshot.
   */
  externalImports?: Map<string, Set<string>>
  /**
   * file -> relative or absolute import specifiers that resolve to no file
   * the graph lists: a missing file, an asset, or a module outside its roots.
   */
  unresolvedImports?: Map<string, Set<string>>
}

/**
 * Scan `srcDir` once (`listSourceFiles` -> read -> parse imports -> resolve)
 * and return the full static import graph. All three graph consumers accept
 * the result, so the file I/O and parsing cost is paid a single time.
 *
 * `roots` lists the directories to scan instead of all of `srcDir`, such as
 * both `src` and `app` of a project whose `srcDir` is the project root. Files
 * stay ordered by their path relative to `srcDir`.
 */
export function buildStaticImportGraph(
  srcDir: string,
  tsconfigPath?: string,
  roots: readonly string[] = [srcDir],
): StaticImportGraph {
  const resolvedSrcDir = resolve(srcDir)
  const directories = new Map<string, Set<string>>()
  const files = sortByPosixRelative(
    resolvedSrcDir,
    collectSourceFiles(
      roots.map((root) => resolve(root)),
      { directories },
    ),
  )
  const fileSet = new Set(files)
  const aliases = readPathAliases(tsconfigPath)
  const context: ResolveContext = {
    aliases: aliases.aliases,
    aliasBaseDir: aliases.baseDir,
    files: fileSet,
    isFile(path) {
      if (fileSet.has(path)) return true
      // A directory listing rules out missing candidates (e.g. Button.ts
      // before Button.tsx). Probe other spellings, symlinks and excluded
      // sources on disk because they can shadow a file in the graph.
      const names = directories.get(dirname(path))
      const name = basename(path)
      if (names && /^[\w.-]+$/.test(name) && !names.has(name.toLowerCase()))
        return false
      return isFile(path)
    },
    resolved: new Map(),
  }
  const staticImporters = new Map<string, Set<string>>()
  const staticImports = new Map<string, Set<string>>()
  const dynamicImports = new Map<string, Set<string>>()
  const dynamicTargets = new Set<string>()
  const externalImports = new Map<string, Set<string>>()
  const unresolvedImports = new Map<string, Set<string>>()

  for (const file of files) {
    staticImporters.set(file, new Set())
    staticImports.set(file, new Set())
    dynamicImports.set(file, new Set())
    externalImports.set(file, new Set())
    unresolvedImports.set(file, new Set())
  }

  for (const file of files) {
    const imports = parseImports(file, readSource(file))
    for (const importRef of imports) {
      const target = resolveImport(importRef.specifier, file, context)
      if (!target) {
        if (
          !importRef.specifier.startsWith('.') &&
          !importRef.specifier.startsWith('/') &&
          !isAbsolute(importRef.specifier)
        ) {
          externalImports.get(file)?.add(importRef.specifier)
        } else {
          unresolvedImports.get(file)?.add(importRef.specifier)
        }
        continue
      }
      if (importRef.kind === 'dynamic') {
        dynamicTargets.add(target)
        dynamicImports.get(file)?.add(target)
        continue
      }
      staticImporters.get(target)?.add(file)
      staticImports.get(file)?.add(target)
    }
  }

  return {
    files,
    fileSet,
    staticImports,
    staticImporters,
    dynamicTargets,
    dynamicImports,
    externalImports,
    unresolvedImports,
  }
}

/**
 * The `src` and `app` directories of each project root: where a project keeps
 * its sources by convention. Missing ones list no files.
 */
export function conventionalSourceRoots(
  ...projectRoots: readonly string[]
): string[] {
  return [
    ...new Set(
      projectRoots.flatMap((root) =>
        ['src', 'app'].map((name) => resolve(root, name)),
      ),
    ),
  ]
}

export function buildCanonicalMap(
  opts: BuildCanonicalMapOptions,
): Record<string, string> {
  const cwd = resolve(opts.cwd)
  const srcDir = resolve(opts.srcDir)
  const { files, staticImports, staticImporters, dynamicTargets } =
    opts.graph ?? buildStaticImportGraph(srcDir, opts.tsconfigPath)

  const globalFiles = getRouteReachableGlobalFiles(
    files,
    srcDir,
    staticImports,
    opts.hoistV,
  )

  const buckets = new Map<string, string>()
  for (const file of files) {
    if (
      staticImporters.get(file)?.size !== 1 ||
      dynamicTargets.has(file) ||
      routeFileRegex.test(file)
    ) {
      buckets.set(file, file)
    }
  }

  const toKey = makeToKey(cwd, opts.keyBy ?? 'cwd-relative')
  const map: Record<string, string> = {}
  for (const file of files) {
    if (globalFiles.has(file)) {
      map[toKey(file)] = '@global'
      continue
    }
    const bucketRoot =
      buckets.get(file) ?? findBucketRoot(file, staticImporters, buckets)
    if (bucketRoot === file) continue
    map[toKey(file)] = toKey(bucketRoot)
  }

  return map
}

export interface ComputeFileRoutesOptions {
  srcDir: string
  tsconfigPath?: string
  cwd: string
  /** pre-built graph from `buildStaticImportGraph` to skip the file scan. */
  graph?: StaticImportGraph
}

/**
 * Map every source file to the set of leaf-route ids whose render closure
 * includes it. This is the input the atom-level hoisting engine needs
 * (`importFileRoutes`): an atom used by `>= threshold` distinct routes is
 * hoisted into the shared `devup-ui.css`, the rest stay in per-route chunks.
 *
 * Keys are POSIX paths relative to `cwd` (the same convention as
 * `buildCanonicalMap`, which matches the extraction filename the loader passes).
 * Route ids are assigned by sorted leaf-route order, so they are stable across
 * runs. A file reachable from no leaf route is omitted (it contributes no route
 * count and therefore never hoists on its own).
 */
export function computeFileRoutes(
  opts: ComputeFileRoutesOptions,
): Record<string, number[]> {
  const cwd = resolve(opts.cwd)
  const srcDir = resolve(opts.srcDir)
  const { files, staticImports } =
    opts.graph ?? buildStaticImportGraph(srcDir, opts.tsconfigPath)

  const { pages, routeShellFilesByDir } = collectRouteEntries(files)
  const leafRoutes = sortByPosixRelative(srcDir, pages)

  const routes = createReach(staticImports, cwd, 'cwd-relative')
  leafRoutes.forEach((page, id) => {
    routes.add(page, id)
    for (const shell of getAncestorRouteShellFiles(
      page,
      srcDir,
      routeShellFilesByDir,
    ))
      routes.add(shell, id)
  })
  return routes.byFile
}

export interface ComputeCompiledFilesOptions {
  srcDir: string
  tsconfigPath?: string
  cwd: string
  /** pre-built graph from `buildStaticImportGraph` to skip the file scan. */
  graph?: StaticImportGraph
}

/**
 * Every source file the bundler will compile for the app's routes: the closure
 * of every route entry over BOTH static and dynamic `import()` edges. Route
 * entries are all App Router route files (pages, route handlers, layouts and
 * the other segment files) and every Pages Router module (`pages/**`,
 * `_app`/`_document` included).
 *
 * This is deliberately WIDER than `computeFileRoutes`, whose closure stops at
 * static edges because a lazily-loaded file belongs to its own chunk for
 * hoisting purposes. Completion tracking needs the opposite guarantee: a file
 * behind `dynamic(() => import(...))` is still compiled, still POSTs
 * `/extract`, and still contributes atoms to the shared sheet — so a base-CSS
 * wait built from the static-only set resolves BEFORE those atoms exist and
 * serves a sheet missing every lazily-loaded component's styles.
 *
 * Keys are POSIX paths relative to `cwd`, matching the extraction filename the
 * loader posts. Returns a sorted array (deterministic across runs). Empty when
 * no route entry is detected, which keeps callers on their idle fallback rather
 * than blocking on a set that can never complete.
 */
export function computeCompiledFiles(
  opts: ComputeCompiledFilesOptions,
): string[] {
  const cwd = resolve(opts.cwd)
  const srcDir = resolve(opts.srcDir)
  const { files, staticImports, dynamicImports } =
    opts.graph ?? buildStaticImportGraph(srcDir, opts.tsconfigPath)

  const compiled = new Set<string>()
  for (const file of files) {
    if (isCompiledRouteEntry(toPosixRelative(srcDir, file))) compiled.add(file)
  }
  expandImports(compiled, staticImports, dynamicImports)

  return [...compiled].map((file) => toPosixRelative(cwd, file)).sort()
}

export interface ComputeReachableFilesOptions {
  srcDir: string
  tsconfigPath?: string
  /** The bundler's entry modules, as absolute paths with or without extension. */
  entries: string[]
  /** pre-built graph from `buildStaticImportGraph` to skip the file scan. */
  graph?: StaticImportGraph
}

/**
 * The source files under `srcDir` a bundler compiles from `entries`: their
 * closure over static and dynamic `import()` edges, as absolute paths in the
 * graph's order. Extracting them before bundling fills the shared stylesheet
 * without the styles of files no entry imports.
 */
export function computeReachableFiles(
  opts: ComputeReachableFilesOptions,
): string[] {
  const { files, fileSet, staticImports, dynamicImports } =
    opts.graph ?? buildStaticImportGraph(opts.srcDir, opts.tsconfigPath)
  const reached = new Set<string>()
  for (const entry of opts.entries) {
    const file = resolveFile(resolve(entry))
    if (file && fileSet.has(file)) reached.add(file)
  }
  expandImports(reached, staticImports, dynamicImports)
  return files.filter((file) => reached.has(file))
}

export interface ComputeFileReachOptions {
  srcDir: string
  tsconfigPath?: string
  cwd: string
  /**
   * Optional explicit entry files (absolute or `cwd`-relative). When provided,
   * these override the default heuristic. Use this when the bundler knows its
   * real entry points (e.g. `rollupOptions.input`); otherwise the heuristic
   * (files with no importer within `srcDir`, plus dynamic-import targets) is
   * used as a fallback.
   */
  entries?: string[]
  keyBy?: GraphKeyMode
  /** pre-built graph from `buildStaticImportGraph` to skip the file scan. */
  graph?: StaticImportGraph
}

/**
 * Bundler-agnostic generalization of `computeFileRoutes`: map every source file
 * to the set of ENTRY ids whose static import closure includes it.
 *
 * "Entries" are the independently-loaded boundaries: files with no importer
 * within `srcDir` plus dynamic-import targets, OR an explicit `entries`
 * override. This is the importer-graph signal that replaces Next's route
 * concept, so atom hoisting works for any bundler.
 *
 * Keys are POSIX paths relative to `cwd` (matching the extraction filename and
 * `buildCanonicalMap` keys). Entry ids are assigned by sorted entry order
 * (stable). A file reached by no entry is omitted. A single-entry app yields
 * reach 1 for everything, so nothing hoists — correct, since one bucket is
 * already optimal there.
 */
export function computeFileReach(
  opts: ComputeFileReachOptions,
): Record<string, number[]> {
  const cwd = resolve(opts.cwd)
  const srcDir = resolve(opts.srcDir)
  const { files, fileSet, staticImports, staticImporters, dynamicTargets } =
    opts.graph ?? buildStaticImportGraph(srcDir, opts.tsconfigPath)

  let entries: string[]
  if (opts.entries && opts.entries.length > 0) {
    entries = opts.entries
      .map((entry) => resolve(cwd, entry))
      .filter((entry) => fileSet.has(entry))
  } else {
    entries = files.filter(
      (file) =>
        (staticImporters.get(file)?.size ?? 0) === 0 ||
        dynamicTargets.has(file),
    )
  }
  entries = sortByPosixRelative(srcDir, [...new Set(entries)])

  const reach = createReach(staticImports, cwd, opts.keyBy ?? 'cwd-relative')
  entries.forEach((entry, id) => reach.add(entry, id))
  return reach.byFile
}

export interface AtomHoistPlan {
  /** atom-hoist threshold to pass to setAtomHoist (clamped to >= 2). */
  threshold: number
  /** canonical bucket -> route ids reaching it (input to importFileRoutes). */
  reachByBucket: Record<string, number[]>
}

/**
 * Shared fold + gate + clamp for atom-level hoisting, used identically by every
 * bundler plugin (next/vite/webpack/rsbuild). Given the canonical (collapse) map
 * and a file -> route-ids reach map, it folds reach onto the canonical bucket
 * (the engine keys property buckets by `canonical(filename)`), skips the
 * `@global` bucket, and returns the hoist plan — or `null` when fewer than two
 * distinct routes exist (atom hoisting is then a no-op; a single bucket is
 * already optimal).
 *
 * Extracting this removes a subtle, error-prone block (fold / `@global` skip /
 * id dedupe / `>= 2` gate / `max(2, n)` clamp) from four plugin copies into one
 * tested place.
 */
export function planAtomHoist(
  canonicalMap: Record<string, string>,
  fileReach: Record<string, number[]>,
  atomHoist: number,
): AtomHoistPlan | null {
  const routes = new Set<number>()
  const buckets = new Map<string, Set<number>>()
  for (const [file, ids] of Object.entries(fileReach)) {
    // The gate counts all routes, including ones reaching only global files.
    for (const id of ids) {
      if (routes.size === 2) break
      routes.add(id)
    }
    const bucket = canonicalMap[file] ?? file
    if (bucket === '@global') continue
    const seen = buckets.get(bucket)
    if (seen) for (const id of ids) seen.add(id)
    else buckets.set(bucket, new Set(ids))
  }
  if (routes.size < 2) return null
  const reachByBucket = Object.fromEntries(
    Array.from(buckets, ([bucket, ids]) => [bucket, [...ids]]),
  )
  return { threshold: Math.max(2, atomHoist), reachByBucket }
}

function getRouteReachableGlobalFiles(
  files: string[],
  srcDir: string,
  staticImports: Map<string, Set<string>>,
  hoistV: number | undefined,
): Set<string> {
  if (hoistV === undefined || hoistV <= 0) return new Set()

  const { pages, routeShellFilesByDir } = collectRouteEntries(files)
  const threshold = Math.max(2, pages.length / hoistV)
  const globalFiles = new Set<string>()
  if (threshold > pages.length) return globalFiles
  const reachedBy = new Map<string, number>()
  for (const page of pages) {
    const reached = new Set([page])
    for (const shell of getAncestorRouteShellFiles(
      page,
      srcDir,
      routeShellFilesByDir,
    ))
      reached.add(shell)
    for (const file of reached) {
      // Every previous page reaching this file also reached all its imports.
      // Once global, neither it nor its descendants need more votes.
      if (globalFiles.has(file)) continue
      const count = (reachedBy.get(file) ?? 0) + 1
      if (count >= threshold) globalFiles.add(file)
      else reachedBy.set(file, count)
      const imports = staticImports.get(file)
      if (imports) for (const target of imports) reached.add(target)
    }
  }
  return globalFiles
}

function collectRouteEntries(files: string[]): {
  pages: string[]
  routeShellFilesByDir: Map<string, string[]>
} {
  const pages: string[] = []
  const routeShellFilesByDir = new Map<string, string[]>()

  for (const file of files) {
    if (!routeFileRegex.test(file)) continue
    if (leafRouteFileRegex.test(file)) {
      pages.push(file)
      continue
    }

    const dir = dirname(file)
    const routeShellFiles = routeShellFilesByDir.get(dir) ?? []
    routeShellFiles.push(file)
    routeShellFilesByDir.set(dir, routeShellFiles)
  }

  return { pages, routeShellFilesByDir }
}

// A route is processed in full before the next one starts. Remembering the
// last route per file replaces a new visited set and a second pass per route.
// Drain the queue for each root so page imports still precede layout imports.
function createReach(
  imports: Map<string, Set<string>>,
  cwd: string,
  keyBy: GraphKeyMode,
) {
  const byFile: Record<string, number[]> = {}
  const files = new Map<
    string,
    { last: number; ids: number[]; targets: Set<string> | undefined }
  >()
  const pending: Set<string>[] = []
  function visit(file: string, id: number) {
    let entry = files.get(file)
    if (!entry) {
      const key =
        keyBy === 'absolute'
          ? file.replaceAll('\\', '/')
          : toPosixRelative(cwd, file)
      entry = {
        last: -1,
        ids: (byFile[key] ??= []),
        targets: imports.get(file),
      }
      files.set(file, entry)
    }
    if (entry.last === id) return
    entry.last = id
    entry.ids.push(id)
    if (entry.targets?.size) pending.push(entry.targets)
  }
  function add(root: string, id: number) {
    visit(root, id)
    for (const targets of pending)
      for (const target of targets) visit(target, id)
    pending.length = 0
  }
  return { byFile, add }
}

function getAncestorRouteShellFiles(
  leafRoute: string,
  srcDir: string,
  routeShellFilesByDir: Map<string, string[]>,
): string[] {
  const routeShellFiles: string[] = []
  let currentDir = dirname(leafRoute)

  while (isInsideDir(srcDir, currentDir)) {
    const currentRouteShellFiles = routeShellFilesByDir.get(currentDir)
    if (currentRouteShellFiles) routeShellFiles.push(...currentRouteShellFiles)
    if (currentDir === srcDir) break
    const parentDir = dirname(currentDir)
    if (parentDir === currentDir) break
    currentDir = parentDir
  }

  return routeShellFiles
}

function expandImports(
  reached: Set<string>,
  staticImports: Map<string, Set<string>>,
  dynamicImports?: Map<string, Set<string>>,
): void {
  // Set iteration visits newly added files in order, once per file even
  // when many entries share dependencies or an import cycle.
  for (const file of reached) {
    const imports = staticImports.get(file)
    if (imports) for (const target of imports) reached.add(target)
    const lazy = dynamicImports?.get(file)
    if (lazy) for (const target of lazy) reached.add(target)
  }
}

/** Order that is the same on every machine, unlike localeCompare. */
export function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Enumerate every extractable source file under `srcDir`, sorted by POSIX path
 * (deterministic order). Skips `node_modules`, dot directories such as
 * `.next` and `.git`, test/spec files, and non-JS/TS
 * files — the SAME filter `buildCanonicalMap` uses internally, so a plugin can
 * pre-warm the extractor over exactly the file set the canonical map was built
 * from. Returns absolute paths. Numbering can collect MDX documents in the
 * same walk without adding them to the JavaScript import graph.
 */
export function listSourceFiles(
  srcDir: string,
  onReadError?: (error: unknown) => boolean,
  mdxFiles?: string[],
): string[] {
  return sortByPosixRelative(
    srcDir,
    collectSourceFiles([srcDir], { onReadError, mdxFiles }),
  )
}

// Roots can overlap. Visit a directory once and let each caller sort the
// entire list once, relative to its own base.
function collectSourceFiles(
  roots: readonly string[],
  {
    onReadError,
    mdxFiles,
    directories,
  }: {
    onReadError?: (error: unknown) => boolean
    mdxFiles?: string[]
    directories?: Map<string, Set<string>>
  },
): string[] {
  const files: string[] = []
  const visited = roots.length > 1 ? new Set<string>() : undefined

  function visit(dir: string): void {
    if (visited?.has(dir)) return
    visited?.add(dir)
    // A handler distinguishes initially absent roots from later read errors.
    if (onReadError && !existsSync(dir)) return
    let entries: Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
      // Only the error callback can observe the traversal order.
      if (onReadError) entries.sort((a, b) => compareCodePoints(a.name, b.name))
    } catch (error) {
      if (onReadError ? onReadError(error) : !existsSync(dir)) return
      throw error
    }
    // Only compare ordinary ASCII names. Unicode normalization and case
    // folding of other names depend on the filesystem.
    if (directories && entries.every(({ name }) => /^[ -~]+$/.test(name)))
      directories.set(
        dir,
        new Set(entries.map(({ name }) => name.toLowerCase())),
      )
    for (const entry of entries) {
      const entryPath = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.'))
          continue
        visit(entryPath)
        continue
      }
      if (!entry.isFile()) continue
      if (isSourceFile(entry.name))
        files.push(isAbsolute(entryPath) ? entryPath : resolve(entryPath))
      else if (mdxFiles && /\.mdx$/i.test(entry.name))
        mdxFiles.push(resolve(entryPath))
    }
  }

  for (const root of roots) visit(root)
  return files
}

/**
 * The files `listSourceFiles` lists under `dir`, listed without blocking and
 * in no particular order. A directory it cannot list lists nothing.
 */
async function listSourceFilesAsync(dir: string): Promise<string[]> {
  let entries: readonly Dirent[]
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const nested = await Promise.all(
    entries.map((entry) => {
      const entryPath = join(dir, entry.name)
      if (entry.isDirectory())
        return entry.name === 'node_modules' || entry.name.startsWith('.')
          ? []
          : listSourceFilesAsync(entryPath)
      return entry.isFile() && isSourceFile(entry.name)
        ? [resolve(entryPath)]
        : []
    }),
  )
  return nested.flat()
}

/**
 * Read the source files under `roots` into `cache` without blocking, as
 * `prefetchSources` does: the passes later run on the cache read none of
 * them again unless it changed. Never rejects.
 */
export async function prefetchSourceFiles(
  roots: readonly string[],
  cache: SourceCache,
): Promise<void> {
  const files = await Promise.all(
    [...new Set(roots)].map((root) => listSourceFilesAsync(resolve(root))),
  )
  await prefetchSources([...new Set(files.flat())], cache)
}

export function isSourceFile(filename: string): boolean {
  return SOURCE_FILE_REGEX.test(filename) && !testFileRegex.test(filename)
}

export function importedSpecifiers(
  filename: string,
  source: string,
): readonly string[] {
  return parseImports(filename, source).map(({ specifier }) => specifier)
}

export function parseImports(
  filename: string,
  source: string,
): ImportReference[] {
  const astImports = parseImportsWithOxc(filename, source)
  if (astImports) return astImports
  return scanImports(source)
}

function parseImportsWithOxc(
  filename: string,
  source: string,
): ImportReference[] | undefined {
  const parser = getOxcParser()
  if (!parser) return undefined

  try {
    const ast = parser.parseSync(filename, source, { sourceType: 'module' })
    const imports: ImportReference[] = []
    collectAstImports(ast, imports)
    return imports
  } catch {
    return undefined
  }
}

function getOxcParser(): OxcParser | undefined {
  if (cachedOxcParser !== undefined) {
    return cachedOxcParser || undefined
  }

  try {
    const require = createRequire(import.meta.url)
    const parser = require('oxc-parser') as Partial<OxcParser>
    cachedOxcParser =
      typeof parser.parseSync === 'function' ? (parser as OxcParser) : false
  } catch {
    cachedOxcParser = false
  }

  return cachedOxcParser || undefined
}

/**
 * @internal test-only: force the cached oxc parser. oxc-parser is an optional
 * peer that is absent in this repo, so the AST path is otherwise unreachable
 * from tests; module state is shared across test files (no per-file reset), so
 * `mock.module` cannot toggle it deterministically. Pass `undefined` to clear
 * the cache and re-detect (back to the regex fallback).
 */
export function __setOxcParserForTest(
  parser: OxcParser | false | undefined,
): void {
  cachedOxcParser = parser
}

function collectAstImports(
  node: unknown,
  imports: ImportReference[],
  seen = new WeakSet<object>(),
): void {
  if (!isRecord(node)) return
  if (seen.has(node)) return
  seen.add(node)

  const type = typeof node.type === 'string' ? node.type : undefined
  if (
    type === 'ImportDeclaration' ||
    type === 'ExportNamedDeclaration' ||
    type === 'ExportAllDeclaration'
  ) {
    // `import type`/`export type ... from` carry importKind/exportKind 'type'.
    // They are erased at build time (no runtime module), so they must NOT
    // become static graph edges — see the regex fallback in `scanImports`.
    // The same applies when every specifier is inline-type
    // (`import { type A } from` / `export { type A } from`).
    if (
      node.importKind !== 'type' &&
      node.exportKind !== 'type' &&
      !hasOnlyInlineTypeSpecifiers(node)
    ) {
      addAstImport(imports, 'static', node.source)
    }
  } else if (type === 'ImportExpression') {
    addAstImport(imports, 'dynamic', node.source ?? node.argument)
  } else if (type === 'CallExpression' && isImportCallee(node.callee)) {
    const firstArgument = Array.isArray(node.arguments)
      ? node.arguments[0]
      : undefined
    addAstImport(imports, 'dynamic', firstArgument)
  } else if (
    type === 'CallExpression' &&
    node.optional !== true &&
    isRecord(node.callee) &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'require' &&
    Array.isArray(node.arguments) &&
    node.arguments.length === 1
  ) {
    const argument: unknown = node.arguments[0]
    if (
      isRecord(argument) &&
      (argument.type === 'Literal' || argument.type === 'StringLiteral') &&
      typeof argument.value === 'string'
    )
      addAstImport(imports, 'static', argument)
  }

  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) {
        collectAstImports(child, imports, seen)
      }
      continue
    }
    collectAstImports(value, imports, seen)
  }
}

// AST counterpart of `isAllInlineTypeSpecifiers`: an import/re-export whose
// specifiers are ALL inline-type is erased by the bundler (no runtime module),
// so it must not become a static graph edge. Default/namespace specifiers
// carry no `type` kind, so their presence keeps the edge.
function hasOnlyInlineTypeSpecifiers(node: Record<string, unknown>): boolean {
  const specifiers = node.specifiers
  if (!Array.isArray(specifiers) || specifiers.length === 0) return false
  return specifiers.every(
    (specifier) =>
      isRecord(specifier) &&
      (specifier.importKind === 'type' || specifier.exportKind === 'type'),
  )
}

function addAstImport(
  imports: ImportReference[],
  kind: ImportReference['kind'],
  node: unknown,
): void {
  const specifier = getStringLiteralValue(node)
  if (specifier) imports.push({ kind, specifier })
}

function getStringLiteralValue(node: unknown): string | undefined {
  if (!isRecord(node)) return undefined
  if (typeof node.value === 'string') return node.value
  if (typeof node.raw === 'string') return node.raw.slice(1, -1)
  return undefined
}

function isImportCallee(node: unknown): boolean {
  if (!isRecord(node)) return false
  return node.type === 'Import' || node.name === 'import'
}

// A brace clause whose specifiers are ALL inline-type (`{ type A, type B }`)
// is erased by the bundler exactly like a statement-level `import type`:
// TypeScript import elision (the Next.js/SWC default) removes the whole
// statement, so no runtime module is ever produced. Counting such an edge as
// static merges a phantom member into a bucket the bundler never compiles —
// the next-plugin coordinator then waits for a file that can never arrive.
// A mixed clause (`{ type A, b }`) still imports the module for `b` and is
// kept. A default/namespace clause is always a value import and is kept.
function isAllInlineTypeSpecifiers(clause: string | undefined): boolean {
  if (!clause?.includes('type')) return false
  const trimmed = clause.trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false
  const specifiers = trimmed
    .slice(1, -1)
    .split(',')
    .map((specifier) => specifier.trim())
    .filter((specifier) => specifier.length > 0)
  return (
    specifiers.length > 0 &&
    specifiers.every((specifier) => /^type\s/.test(specifier))
  )
}

// The leading `(type\s+)?` is CAPTURED (not skipped) so we can drop type-only
// statements: `import type ... from` / `export type ... from` are erased by
// the bundler and produce NO runtime module — counting them as static graph
// edges merges phantom members into a bucket that the bundler never compiles,
// which is exactly what forced the coordinator's wall-clock fail-open to fire.
// The clause between the keyword and `from` is captured too, so all-inline-
// type specifier lists (`import { type A } from` / `export { type A } from`)
// — which the bundler also erases — are dropped via
// `isAllInlineTypeSpecifiers`. Mixed lists (`import { type A, b } from`)
// keep importing the module for `b`, so they are kept.
// Consume whole literals before looking for keywords inside their payloads.
// Real import/export matches start before their specifier's opening quote.
const quotedLiteral =
  /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`/.source
const staticImportRegex = new RegExp(
  `${quotedLiteral}|${/\bimport\s+(type\s+)?(?:([^'"`]*?)\s+from\s*)?(['"])([^'"]+)\3/.source}`,
  'gm',
)
const exportFromRegex = new RegExp(
  `${quotedLiteral}|${/\bexport\s+(type\s+)?(\*[^'"`]*?|\{[^}]*\})\s+from\s*(['"])([^'"]+)\3/.source}`,
  'gm',
)
const dynamicImportRegex = new RegExp(
  `${quotedLiteral}|${/\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/.source}`,
  'gm',
)
const requireRegex = new RegExp(
  `${quotedLiteral}|${/(?<![\w$.]|\.\s*|\bnew\s+)\brequire\s*\(\s*("(?:\\(?:\r\n|[\s\S])|[^"\\\r\n])*"|'(?:\\(?:\r\n|[\s\S])|[^'\\\r\n])*')\s*\)/.source}`,
  'gm',
)

function scanImports(source: string): ImportReference[] {
  const imports: ImportReference[] = []
  const code = stripComments(source)
  // Each pattern also scans every string literal. Skip passes whose keyword
  // cannot match. Check after stripping comments, e.g. import/* lazy */(...).
  const hasImport = code.includes('import')
  if (hasImport) {
    for (const match of code.matchAll(staticImportRegex)) {
      if (!match[4] || match[1] || isAllInlineTypeSpecifiers(match[2])) continue
      imports.push({ kind: 'static', specifier: match[4] })
    }
  }
  if (/\bexport\s+(?:type\s+)?[*{]/.test(code)) {
    for (const match of code.matchAll(exportFromRegex)) {
      if (!match[4] || match[1] || isAllInlineTypeSpecifiers(match[2])) continue
      imports.push({ kind: 'static', specifier: match[4] })
    }
  }
  if (hasImport && /\bimport\s*\(/.test(code)) {
    for (const match of code.matchAll(dynamicImportRegex)) {
      if (match[2]) imports.push({ kind: 'dynamic', specifier: match[2] })
    }
  }
  if (code.includes('require')) {
    for (const match of code.matchAll(requireRegex)) {
      const specifier = match[1] ? decodeStringLiteral(match[1]) : undefined
      if (specifier) imports.push({ kind: 'static', specifier })
    }
  }
  return imports
}

function stripComments(source: string): string {
  if (!source.includes('`') && !source.includes('//') && !source.includes('/*'))
    return source
  // Copy unchanged spans together. Even a single URL in a long source file
  // can enter this path without a comment to strip.
  let result = ''
  let start = 0
  let index = 0
  let quote: false | '"' | "'" | '`' = false

  while (index < source.length) {
    const char = source[index]
    const next = source[index + 1]

    if (quote) {
      // Template-literal CONTENTS are blanked (delimiters and newlines kept):
      // embedded code snippets (docs sites, codegen templates) would otherwise
      // look like real import statements to the scanners below and create
      // phantom graph edges for files the bundler never loads. Contents of
      // '/" strings are preserved — import specifiers themselves are read from
      // those literals by the scan regexes.
      if (quote === '`') {
        if (char === '\\') {
          result += '  '
          index += 2
          continue
        }
        result += char === '`' || char === '\n' ? char : ' '
        if (char === '`') {
          quote = false
          start = index + 1
        }
        index += 1
        continue
      }
      if (char === '\\') {
        index += 2
        continue
      }
      if (char === quote) quote = false
      index += 1
      continue
    }

    if (char === '"' || char === "'" || char === '`') {
      quote = char
      if (char === '`') result += source.slice(start, index + 1)
      index += 1
      continue
    }

    if (char === '/' && next === '/') {
      result += source.slice(start, index)
      while (index < source.length && source[index] !== '\n') {
        result += ' '
        index += 1
      }
      start = index
      continue
    }

    if (char === '/' && next === '*') {
      result += source.slice(start, index)
      result += '  '
      index += 2
      while (
        index < source.length &&
        !(source[index] === '*' && source[index + 1] === '/')
      ) {
        result += source[index] === '\n' ? '\n' : ' '
        index += 1
      }
      result += '  '
      index += 2
      start = index
      continue
    }

    index += 1
  }

  return quote === '`' ? result : result + source.slice(start)
}

function readPathAliases(tsconfigPath: string | undefined): {
  aliases: PathAlias[]
  baseDir: string
} {
  if (!tsconfigPath || !existsSync(tsconfigPath)) {
    return { aliases: [], baseDir: process.cwd() }
  }

  const configPath = resolve(tsconfigPath)
  const configDir = dirname(configPath)
  try {
    const { paths, pathsDir, baseUrl } = readTsconfigPaths(
      configPath,
      new Set(),
    )
    // As TypeScript resolves them: against `baseUrl`, else against the
    // directory of the config that declares `paths`
    const baseDir = baseUrl ?? pathsDir ?? configDir
    if (!paths) return { aliases: [], baseDir }

    const aliases: PathAlias[] = []
    for (const [alias, targetList] of Object.entries(paths)) {
      if (!Array.isArray(targetList)) continue
      const starIndex = alias.indexOf('*')
      aliases.push({
        prefix: starIndex === -1 ? alias : alias.slice(0, starIndex),
        suffix: starIndex === -1 ? '' : alias.slice(starIndex + 1),
        targets: targetList.filter(
          (target): target is string => typeof target === 'string',
        ),
      })
    }

    aliases.sort((a, b) => b.prefix.length - a.prefix.length)
    return { aliases, baseDir }
  } catch {
    return { aliases: [], baseDir: configDir }
  }
}

interface TsconfigPaths {
  /** `compilerOptions.paths` of the nearest config that sets it */
  paths?: Record<string, unknown>
  /** The directory of the config that sets `paths` */
  pathsDir?: string
  /** `compilerOptions.baseUrl` of the nearest config that sets it, resolved */
  baseUrl?: string
}

/**
 * `paths` and `baseUrl` as TypeScript sees them for `configPath`: its own
 * values, else those of the configs it `extends`, a later entry winning over
 * an earlier one. A config already on the chain is skipped: TypeScript
 * reports the cycle.
 */
function readTsconfigPaths(
  configPath: string,
  chain: ReadonlySet<string>,
): TsconfigPaths {
  if (chain.has(configPath)) return {}
  const config: unknown = JSON.parse(
    stripTrailingCommas(stripComments(readFileSync(configPath, 'utf-8'))),
  )
  if (!isRecord(config)) return {}
  const configDir = dirname(configPath)
  const next = new Set(chain).add(configPath)
  let inherited: TsconfigPaths = {}
  for (const entry of tsconfigExtends(config.extends)) {
    const parent = resolveTsconfigExtends(entry, configDir)
    if (parent) inherited = { ...inherited, ...readTsconfigPaths(parent, next) }
  }
  const options = isRecord(config.compilerOptions) ? config.compilerOptions : {}
  return {
    ...inherited,
    ...(isRecord(options.paths)
      ? { paths: options.paths, pathsDir: configDir }
      : {}),
    ...(typeof options.baseUrl === 'string'
      ? { baseUrl: resolve(configDir, options.baseUrl) }
      : {}),
  }
}

/** The entries of a tsconfig `extends`: one name, or a list of them (TS 5) */
function tsconfigExtends(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/**
 * The file a tsconfig `extends` entry names, as TypeScript finds it: a path
 * relative to the config (`.json` may be left out), or a package in
 * `node_modules`. A package name alone means its `tsconfig` field, else its
 * `tsconfig.json`; a path inside a package may leave out `.json`.
 */
function resolveTsconfigExtends(
  entry: string,
  configDir: string,
): string | undefined {
  if (entry.startsWith('.') || isAbsolute(entry))
    return withJsonExtension(resolve(configDir, entry))
  const parts = entry.split('/')
  const nameLength = entry.startsWith('@') ? 2 : 1
  const packageDir = findPackage(
    configDir,
    parts.slice(0, nameLength).join('/'),
  )
  if (!packageDir) return undefined
  if (parts.length > nameLength)
    return withJsonExtension(join(packageDir, ...parts.slice(nameLength)))
  const manifest: unknown = JSON.parse(
    readFileSync(join(packageDir, 'package.json'), 'utf-8'),
  )
  const field = isRecord(manifest) ? manifest.tsconfig : undefined
  return withJsonExtension(
    join(packageDir, typeof field === 'string' ? field : 'tsconfig.json'),
  )
}

function withJsonExtension(path: string): string | undefined {
  return [path, `${path}.json`].find(isFile)
}

function stripTrailingCommas(json: string): string {
  return json.replace(/,\s*([}\]])/g, '$1')
}

function resolveImport(
  specifier: string,
  importer: string,
  context: ResolveContext,
): string | undefined {
  const candidateBases: string[] = []

  if (specifier.startsWith('.')) {
    candidateBases.push(resolve(dirname(importer), specifier))
  } else if (specifier.startsWith('/')) {
    candidateBases.push(resolve(specifier))
  } else {
    candidateBases.push(...resolveAliasCandidates(specifier, context))
  }

  for (const candidateBase of candidateBases) {
    const resolvedFile = resolveFileOnce(candidateBase, context)
    if (!resolvedFile) continue
    if (!context.files.has(resolvedFile)) continue
    return resolvedFile
  }

  return undefined
}

/** A module an import resolved to, as `setModuleResolver` expects it. */
export interface ResolvedModule {
  path: string
  code: string
}

export interface CreateModuleResolverOptions {
  cwd?: string
  tsconfigPath?: string
  /**
   * The name the plugin extracts a file under, given its absolute path. A
   * resolved module is extracted under this name, so it has to be the one the
   * bundler later extracts the same file under.
   */
  toId?: (path: string) => string
  readonly allowPackage?: (specifier: string) => boolean
  readonly onPackageManifest?: (path: string) => void
  /**
   * The package `exports` conditions the bundler resolves an import with,
   * such as `browser` or `development`. `default` always applies. Where a
   * package lists several that apply, its own order decides, as in Node and
   * every bundler.
   */
  readonly conditions?: readonly string[]
  /**
   * Read a resolved module this way instead of reading it again only once
   * its stamp changes: a discovery hands over the code it already read.
   */
  readonly readCode?: (path: string) => string
}

/** The conditions of an import when the bundler does not say which */
const DEFAULT_CONDITIONS = ['import', 'module', 'node']

/**
 * Resolve the imports of extracted files like the bundler: relative paths,
 * tsconfig `paths`, then packages in `node_modules` (`exports` conditions,
 * `module`, `main`), reading each module.
 */
export function createModuleResolver({
  cwd = process.cwd(),
  tsconfigPath = join(cwd, 'tsconfig.json'),
  toId = (path) => path,
  allowPackage,
  onPackageManifest,
  conditions = DEFAULT_CONDITIONS,
  readCode: readGiven,
}: CreateModuleResolverOptions = {}): (
  specifier: string,
  importer: string,
) => ResolvedModule | undefined {
  const { aliases, baseDir } = readPathAliases(tsconfigPath)
  const packages = new Map<string, CachedPackage>()
  const snapshotEntries = new WeakMap<object, Map<string, CachedPackage>>()
  const sources = new Map<string, CachedSource>()
  /**
   * `resolvePackage`, remembered per importing directory while the manifest
   * and the entry stay unchanged. A miss is not remembered: the package may
   * be installed later.
   */
  const resolveCachedPackage = (specifier: string, from: string) => {
    const dir = dirname(from)
    const key = `${dir}\0${specifier}`
    const cached = packages.get(key)
    if (
      cached &&
      fileStamp(cached.manifest) === cached.stamp &&
      isFile(cached.path)
    ) {
      onPackageManifest?.(cached.manifest)
      return cached.path
    }
    // Still search from each importer: a closer installation may shadow the
    // shared one. Only reuse a successful entry of the same physical package
    // and subpath within one synchronous snapshot.
    const parts = specifier.split('/')
    const nameLength = specifier.startsWith('@') ? 2 : 1
    const packageDir = findPackage(dir, parts.slice(0, nameLength).join('/'))
    if (!packageDir) return undefined
    const snapshot = activeSourceSnapshot()
    let entries = snapshot && snapshotEntries.get(snapshot)
    if (snapshot && !entries) {
      entries = new Map()
      snapshotEntries.set(snapshot, entries)
    }
    const entryKey = `${packageDir}\0${specifier}`
    const shared = entries?.get(entryKey)
    if (
      shared &&
      isSnapshotFile(shared.path) &&
      isSnapshotFile(shared.manifest)
    ) {
      onPackageManifest?.(shared.manifest)
      packages.set(key, shared)
      return shared.path
    }
    const found = join(packageDir, 'package.json')
    const manifest = onPackageManifest
      ? realpathSync(found)
      : manifestStampPath(found)
    onPackageManifest?.(manifest)
    const path = resolvePackage(
      packageDir,
      found,
      ['.', ...parts.slice(nameLength)].join('/'),
      conditions,
    )
    if (path) {
      const entry = { manifest, stamp: fileStamp(manifest), path }
      packages.set(key, entry)
      entries?.set(entryKey, entry)
    }
    return path
  }
  /**
   * The file's code, read again only once its stamp changes. A miss reads
   * through the shared source cache, which holds what the prepasses read.
   */
  const readStamped = (path: string) => {
    const stamp = fileStamp(path)
    const cached = sources.get(path)
    if (cached && cached.stamp === stamp) return cached.code
    const code = readSource(path)
    sources.set(path, { stamp, code })
    return code
  }
  const readCode = readGiven ?? readStamped
  /** The project file `specifier` names from `from`, before packages. */
  const resolveProjectFile = (specifier: string, from: string) => {
    if (specifier.startsWith('.'))
      return resolveSourceFile(resolve(dirname(from), specifier))
    if (isAbsolute(specifier)) return resolveSourceFile(specifier)
    for (const candidate of resolveAliasCandidates(specifier, {
      aliases,
      aliasBaseDir: baseDir,
    })) {
      const path = resolveSourceFile(candidate)
      if (path) return path
    }
    return undefined
  }
  /**
   * Keep each snapshot's resolutions separate even when a later pass reuses
   * the source cache. Only a successful tsconfig alias is independent of
   * the importer. Relative paths and misses stay local to each directory,
   * and a package lookup below still starts at the importer.
   */
  const projectFiles = new WeakMap<object, Map<string, string | undefined>>()
  const findProjectFile = (specifier: string, from: string) => {
    const snapshot = activeSourceSnapshot()
    const cache = snapshot ?? activeSourceCache()
    if (cache === undefined) return resolveProjectFile(specifier, from)
    let found = projectFiles.get(cache)
    if (found === undefined) {
      found = new Map()
      projectFiles.set(cache, found)
    }
    const key = `${dirname(from)}\0${specifier}`
    if (found.has(key)) return found.get(key)
    const alias =
      snapshot &&
      aliases.length > 0 &&
      !specifier.startsWith('.') &&
      !isAbsolute(specifier)
        ? `\0${specifier}`
        : undefined
    if (alias) {
      const hit = found.get(alias)
      if (hit) return hit
    }
    const path = resolveProjectFile(specifier, from)
    found.set(alias && path ? alias : key, path)
    return path
  }
  return (specifier, importer) => {
    const from = resolve(cwd, importer)
    const path =
      findProjectFile(specifier, from) ??
      (!specifier.startsWith('.') &&
      !isAbsolute(specifier) &&
      (allowPackage?.(specifier) ?? true)
        ? resolveCachedPackage(specifier, from)
        : undefined)
    return path ? { path: toId(path), code: readCode(path) } : undefined
  }
}

interface CachedPackage {
  manifest: string
  stamp: string | undefined
  path: string
}

interface CachedSource {
  stamp: string | undefined
  code: string
}

// Native resolution avoids probing each ancestor from JS. It can change
// the casing on Windows, so use it only for the private stat path.
// Module IDs and the paths observed by manifest consumers keep their spelling.
function manifestStampPath(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return realpathSync(path)
  }
}

/** `resolveFile`, also completing a name like `theme.css` to `theme.css.ts`. */
function resolveSourceFile(base: string): string | undefined {
  if (!sourceExtensions.includes(extname(base)))
    return resolveWithExtensions(base)
  const found = sourceFileCandidates(base).find(isFile)
  return found && resolve(found)
}

function resolvePackage(
  packageDir: string,
  manifestPath: string,
  subpath: string,
  conditions: readonly string[],
): string | undefined {
  const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf-8'))
  if (!isRecord(manifest) || Array.isArray(manifest)) {
    throw new PackageManifestShapeError(manifestPath)
  }
  const found = resolvePackageEntry(packageDir, manifest, subpath, conditions)
  return found && realpathSync(found)
}

function findPackage(dir: string, name: string): string | undefined {
  const packageDir = join(dir, 'node_modules', name)
  if (isFile(join(packageDir, 'package.json'))) return packageDir
  const parent = dirname(dir)
  return parent === dir ? undefined : findPackage(parent, name)
}
function resolvePackageEntry(
  dir: string,
  manifest: Record<string, unknown>,
  subpath: string,
  conditions: readonly string[],
): string | undefined {
  if (manifest.exports !== undefined) {
    // The resolver cannot tell an import from a `require`, so a package that
    // exports only to `require` still resolves for a CommonJS source.
    const target =
      exportsTarget(manifest.exports, subpath, conditions) ??
      exportsTarget(manifest.exports, subpath, requireConditions(conditions))
    return target === undefined
      ? undefined
      : resolveSourceFile(join(dir, target))
  }
  if (subpath !== '.') return resolveSourceFile(join(dir, subpath))
  const main = [manifest.module, manifest.main].find(
    (entry): entry is string => typeof entry === 'string',
  )
  return resolveSourceFile(join(dir, main ?? 'index'))
}

/** `conditions` as a `require` call resolves them */
function requireConditions(conditions: readonly string[]): string[] {
  return conditions.map((condition) =>
    condition === 'import' ? 'require' : condition,
  )
}

function exportsTarget(
  exports: unknown,
  subpath: string,
  conditions: readonly string[],
): string | undefined {
  const subpaths =
    isRecord(exports) && !Array.isArray(exports)
      ? Object.keys(exports).filter((key) => key.startsWith('.'))
      : []
  if (subpaths.length === 0) {
    return subpath === '.' ? conditionTarget(exports, conditions) : undefined
  }
  const map = exports as Record<string, unknown>
  if (subpath in map) return conditionTarget(map[subpath], conditions)
  for (const key of subpaths) {
    const [prefix, suffix = ''] = key.split('*')
    if (
      key.includes('*') &&
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix) &&
      subpath.length >= prefix.length + suffix.length
    ) {
      const matched = subpath.slice(
        prefix.length,
        subpath.length - suffix.length,
      )
      return conditionTarget(map[key], conditions)?.replaceAll('*', matched)
    }
  }
  return undefined
}

/**
 * The target of the first branch, in the package's own order, whose
 * condition is `default` or one of `conditions` and that leads to a target
 */
function conditionTarget(
  value: unknown,
  conditions: readonly string[],
): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map((entry) => conditionTarget(entry, conditions))
      .find(Boolean)
  }
  if (!isRecord(value)) return undefined
  return Object.entries(value)
    .filter(
      ([condition]) =>
        condition === 'default' || conditions.includes(condition),
    )
    .map(([, branch]) => conditionTarget(branch, conditions))
    .find(Boolean)
}
function resolveAliasCandidates(
  specifier: string,
  context: Pick<ResolveContext, 'aliases' | 'aliasBaseDir'>,
): string[] {
  const candidates: string[] = []
  for (const alias of context.aliases) {
    if (
      !specifier.startsWith(alias.prefix) ||
      !specifier.endsWith(alias.suffix)
    ) {
      continue
    }
    const matched = specifier.slice(
      alias.prefix.length,
      specifier.length - alias.suffix.length,
    )
    for (const target of alias.targets) {
      candidates.push(
        resolve(context.aliasBaseDir, target.replace('*', matched)),
      )
    }
  }
  return candidates
}

/** `resolveFile`, asking the disk once for each target of `resolved` */
function resolveFileOnce(
  candidateBase: string,
  { isFile, resolved }: ResolveContext,
): string | undefined {
  if (resolved.has(candidateBase)) return resolved.get(candidateBase)
  const file = resolveFile(candidateBase, isFile)
  resolved.set(candidateBase, file)
  return file
}

function resolveFile(
  candidateBase: string,
  fileExists = isFile,
): string | undefined {
  const ext = extname(candidateBase)
  if (ext) {
    if (!sourceExtensions.includes(ext)) return undefined
    const found = sourceFileCandidates(candidateBase).find(fileExists)
    return found && resolve(found)
  }

  return resolveWithExtensions(candidateBase, fileExists)
}

function resolveWithExtensions(
  candidateBase: string,
  fileExists = isFile,
): string | undefined {
  for (const jsExtension of jsExtensions) {
    const candidate = `${candidateBase}${jsExtension}`
    if (fileExists(candidate)) return resolve(candidate)
  }
  for (const jsExtension of jsExtensions) {
    const candidate = join(candidateBase, `index${jsExtension}`)
    if (fileExists(candidate)) return resolve(candidate)
  }

  return undefined
}

/**
 * Most candidates `resolveFile` tries do not exist, so a missing one is
 * answered without an error made and caught for it.
 */
function isFile(path: string): boolean {
  if (isSnapshotFile(path)) return true
  try {
    return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false
  } catch {
    return false
  }
}

function isInsideDir(dir: string, file: string): boolean {
  const relPath = relative(dir, file)
  return relPath === '' || (!relPath.startsWith('..') && !isAbsolute(relPath))
}

function findBucketRoot(
  file: string,
  staticImporters: Map<string, Set<string>>,
  buckets: Map<string, string>,
): string {
  const path: string[] = []
  let current = file
  while (!buckets.has(current)) {
    // A provisional self-root makes a back edge stop at the cycle entry.
    buckets.set(current, current)
    path.push(current)
    const [parent] = staticImporters.get(current) ?? []
    if (parent === undefined) break
    current = parent
  }

  const root = buckets.get(current)!
  // Compress the path up to (but not into) the cycle. Each member of a
  // closed cycle must keep its own bucket, even when reached from a tail.
  for (const step of path) {
    if (step === current) break
    buckets.set(step, root)
  }
  return root
}

function toPosixRelative(from: string, to: string): string {
  // Graph paths are already resolved. Only strip a complete directory prefix.
  // Siblings, mixed roots and unnormalized paths still use node:path.
  if (to[from.length] === sep && to.startsWith(from) && isAbsolute(from)) {
    const child = to.slice(from.length + 1)
    if (!/(^|[\\/])\.{0,2}([\\/]|$)/.test(child)) {
      return child.replaceAll('\\', '/')
    }
  }
  return relative(from, to).replaceAll('\\', '/')
}

/**
 * `files` sorted by their POSIX paths relative to `base`, in
 * `compareCodePoints` order. Each path is made relative once instead of at
 * every comparison.
 */
function sortByPosixRelative(base: string, files: readonly string[]): string[] {
  return files
    .map((file) => ({ file, key: toPosixRelative(base, file) }))
    .sort((a, b) => compareCodePoints(a.key, b.key))
    .map(({ file }) => file)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** @internal CLI entry, extracted from the `import.meta.main` guard so it is
 * reachable from tests (the guard itself never runs under the test runner). */
export function runImportGraphCli(argv: string[]): void {
  const [srcDirArg, cwdArg = process.cwd(), tsconfigPathArg, outFileArg] = argv

  if (!srcDirArg) {
    console.error(
      'Usage: bun packages/next-plugin/src/import-graph.ts <srcDir> [cwd] [tsconfigPath] [outFile]',
    )
    process.exit(1)
    return
  }

  const cwd = resolve(cwdArg)
  const srcDir = resolve(cwd, srcDirArg)
  const tsconfigPath = tsconfigPathArg
    ? resolve(cwd, tsconfigPathArg)
    : undefined
  const map = buildCanonicalMap({ cwd, srcDir, tsconfigPath })
  const json = `${JSON.stringify(map, null, 2)}\n`

  if (outFileArg) {
    writeFileSync(resolve(cwd, outFileArg), json)
  } else {
    console.info(json.trimEnd())
  }
}

if (import.meta.main) runImportGraphCli(process.argv.slice(2))
