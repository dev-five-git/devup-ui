import { createHash } from 'node:crypto'
import {
  existsSync,
  opendirSync,
  statSync,
  writeFile,
  writeFileSync,
} from 'node:fs'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

import {
  type CompilerSession,
  getFileNumByFilename,
  openCompilerSession,
} from '@devup-ui/plugin-utils'

import {
  coordinatorRequestRejection,
  createCoordinatorToken,
} from './coordinator-auth'
import { formatPortFile, removeOwnPortFile } from './coordinator-port'
import { elapsedMs, profileStart, reportProfile } from './profile'
import { nextTurn, whenQuiet } from './quiet'
import {
  type SessionStateContents,
  type SessionStateFiles,
  sessionStateManifestFile,
  writeSessionState,
  writeSessionStateSync,
} from './session-state'
import {
  createStructureTracker,
  stampFile,
  type StructureOptions,
  watchSources,
} from './structure'
import { type DevupWasm, withModuleResolver } from './wasm'
import { rewriteCssImports, workerSnapshot } from './worker-prewarm'

export interface CoordinatorOptions {
  /**
   * The app's output directory. Coordinators are kept per resolved `distDir`:
   * starting one replaces only the previous coordinator of the same app.
   */
  distDir: string
  /** The app's engine, from `openCoordinatorCompiler(distDir, ...)`. */
  wasm: DevupWasm
  package: string
  cssDir: string
  singleCss: boolean
  sheetFile: string
  classMapFile: string
  fileMapFile: string
  importAliases: Record<string, string | null>
  coordinatorPortFile: string
  /**
   * Canonical (single-importer collapse) map: cwd-relative POSIX source path ->
   * its canonical bucket path (or the `@global` sentinel). Used to wait for ALL
   * members of a shared CSS bucket before serving it, instead of guessing
   * completion from idle time. Empty when collapse is disabled.
   */
  canonicalMap: Record<string, string>
  /**
   * Route-reachable source graph closure (cwd-relative POSIX). Used both as the
   * production prewarm target and as the deterministic base-css completion
   * signal. It may include imports Turbopack later erases, but prewarming still
   * extracts those files into the sheet. Empty when no routes are detected or
   * the best-effort graph pass failed, in which case the legacy idle heuristic
   * below is the fallback.
   */
  expectedBaseFiles?: string[]
  /**
   * Files synchronously extracted before a production Turbopack build starts.
   * They seed completion tracking because their atoms already exist in the
   * shared WASM sheet even though their loaders have not POSTed `/extract` yet.
   */
  prewarmedFiles?: string[]
  /**
   * Production outputs extracted before Turbopack starts. A loader that
   * receives byte-identical source can return this result without a second
   * WASM extraction; the shared sheet is already populated.
   */
  prewarmedOutputs?: Map<string, PrewarmedOutput>
  /** Generate transform source maps. Defaults to true for existing callers. */
  sourceMap?: boolean
  /** Track source deletions between edits. Only one-shot builds opt out. */
  watch?: boolean
  /**
   * Idle threshold (ms) for the base-css `/css` wait. Defaults to 2500.
   * FALLBACK ONLY — used when `expectedBaseFiles` is empty (no deterministic
   * signal available). Exposed for tests; the plugin omits it.
   */
  idleThresholdMs?: number
  /**
   * Quiet window (ms) after which a wait whose known files are still missing
   * gives up with an error naming them, instead of serving partial CSS. The
   * production plugin prewarms its whole route closure, so this only fires
   * when that closure and the loaders disagree. Defaults to 10000. Exposed for
   * tests; the plugin omits it.
   */
  quietMs?: number
  /**
   * Hard timeout (ms) for both the idle and per-bucket waits. A wait that hits
   * it answers `/css` with an error rather than partial CSS. Defaults to 60000.
   * Exposed for tests; the plugin omits it.
   */
  maxWaitMs?: number
  /**
   * Development only: the files the registered theme was read from, and how
   * to register it again. Before each `/css` and `/extract` the coordinator
   * re-registers the theme once one of those files changed, since Next does
   * not reload next.config for devup.json. `reload` returns the new file list.
   */
  theme?: {
    files: string[]
    reload: () => string[]
  }
  /**
   * Development only, per-file CSS: import the stylesheet of a file that has
   * a bucket of its own under a name made of its content (see
   * `cssVersion`), so an edit delivers its rules in the same Turbopack update
   * as its markup instead of in a second one after a rewrite of the base CSS.
   */
  versionCss?: boolean
  /**
   * Development only: answer `/extract` without waiting for the writes
   * Turbopack never reads, the state snapshot and, with per-file CSS, the
   * file's own stylesheet on disk (its imports name `devup-ui.css`). They
   * only let a restart continue the session, so they finish after the answer
   * instead of in front of every edit; `close` still writes the newest
   * snapshot. Writes of `devup-ui.css` and of stamps, which Turbopack
   * watches, are still waited for.
   */
  persistInBackground?: boolean
  /**
   * Development only: the import graph the canonical map, the file numbers
   * and the shared class slots were planned from is planned again whenever a
   * change reaches what it read (a file added, deleted or renamed, or what a
   * file imports), and the loaders of the files whose extraction that changes
   * run again. So the state the session settles in is the state a fresh
   * start of the same sources makes.
   */
  structure?: StructureOptions
}

export interface PrewarmedOutput {
  code: string
  cssFile?: string
  map?: string
  source: string
  updatedBaseStyle: boolean
  /** Files the extraction read through the module resolver */
  dependencies?: string[]
}

interface ExtractOutputSnapshot extends Omit<PrewarmedOutput, 'source'> {
  css?: string
}

/**
 * Copy every WASM-backed getter once, then release its Rust allocation. The
 * engine serializes `css` only when it is read, so a caller that never uses it
 * passes `withCss = false`. For versioned imports only an unnumbered
 * stylesheet can still need this change signal to refresh the base CSS.
 */
export function takeExtractOutput(
  output: ReturnType<DevupWasm['codeExtract']>,
  withCss: boolean | 'unversioned' = true,
): ExtractOutputSnapshot {
  try {
    const cssFile = output.cssFile
    const readCss =
      withCss === 'unversioned'
        ? cssFile && getFileNumByFilename(cssFile) === null
        : withCss
    return {
      code: output.code,
      css: readCss ? output.css : undefined,
      cssFile,
      map: output.map,
      updatedBaseStyle: output.updatedBaseStyle,
      dependencies: output.dependencies,
    }
  } finally {
    output.free()
  }
}

// Latest-Wins Coalescing Serializer.
//
// Multiple Turbopack workers may call /extract concurrently, each producing
// CSS for the same target file (especially `devup-ui.css` in singleCss mode
// where every file writes to it). Naive `writeFile` calls run in parallel via
// libuv's thread pool with no completion-order guarantees, so a stale snapshot
// can clobber a fresher one — leaving the on-disk CSS missing rules whose
// class names already landed in the JSX markup.
//
// `safeWrite` solves this with a per-path FIFO chain + content coalescing:
//   1. Each call records the latest content for the path (overwrites earlier).
//   2. The next disk write is chained after the previous one for the same
//      path, guaranteeing serial execution in invocation order.
//   3. When the chained write actually runs, it pulls the most recent content
//      (not the original captured value), so intermediate snapshots between
//      enqueue-time and run-time are coalesced into a single write.
//
// Net effect: race becomes mathematically impossible (single-threaded JS +
// FIFO queue), and total disk IO drops dramatically because N stale snapshots
// for the same file are collapsed into 1 effective write.
const writeChain = new Map<string, Promise<void>>()

interface PendingWrite {
  run: () => Promise<void>
  runSync: () => void
}

const latestWrite = new Map<string, PendingWrite>()
/** The write running for each key */
const runningWrite = new Map<string, PendingWrite>()

function enqueueWrite(key: string, write: PendingWrite): Promise<void> {
  // Always record the most recent write for this key so a queued run picks
  // up the latest snapshot when it runs.
  latestWrite.set(key, write)

  // Swallow any prior error solely for chaining purposes — the actual caller
  // that hit the error already saw it via the returned promise, but we must
  // not let one failure poison every subsequent write for this key.
  const prev = (writeChain.get(key) ?? Promise.resolve()).catch(() => {})

  const next = prev.then(async () => {
    const final = latestWrite.get(key)
    // An earlier chained run already consumed the latest write for this key;
    // nothing new to write.
    if (final === undefined) return
    latestWrite.delete(key)
    runningWrite.set(key, final)
    try {
      await final.run()
    } finally {
      runningWrite.delete(key)
    }
  })

  writeChain.set(key, next)
  return next
}

function safeWrite(path: string, content: string): Promise<void> {
  return enqueueWrite(path, {
    run: () =>
      new Promise<void>((resolve, reject) => {
        writeFile(path, content, 'utf-8', (err) => {
          if (err) reject(err)
          else resolve()
        })
      }),
    runSync: () => writeFileSync(path, content, 'utf-8'),
  })
}

/**
 * Write the sheet, class map and file map as one snapshot: each file is
 * replaced atomically, and the manifest written after them lets a restore
 * tell a complete snapshot from a mix of two (see `readSessionState`).
 */
function persistState(
  files: SessionStateFiles,
  contents: SessionStateContents,
): Promise<void> {
  return enqueueWrite(sessionStateManifestFile(files), {
    run: () => writeSessionState(files, contents),
    runSync: () => writeSessionStateSync(files, contents),
  })
}

function sameState(a: SessionStateContents, b: SessionStateContents): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
}

/**
 * `persistState` for one coordinator, leaving out a snapshot equal to the last
 * one it asked to write: the caller waits for the write that holds it instead.
 * Most extractions of a first compile change no state (the shared slots are
 * reserved before it), and every state write replaces four files in the
 * project directory, which Next watches. A write that fails is forgotten, so
 * the next snapshot is written again.
 */
function createStatePersister(
  files: SessionStateFiles,
): (contents: SessionStateContents) => Promise<void> {
  let last:
    { contents: SessionStateContents; written: Promise<void> } | undefined
  return (contents) => {
    if (last && sameState(last.contents, contents)) return last.written
    const entry = { contents, written: persistState(files, contents) }
    last = entry
    entry.written.catch(() => {
      if (last === entry) last = undefined
    })
    return entry.written
  }
}

/**
 * Leave `write` running without waiting for it: a failure is reported, and
 * the next snapshot is written again (see `createStatePersister`).
 */
function inBackground(write: Promise<void>): void {
  write.catch((error: unknown) => {
    console.error('[devup-ui] coordinator: a background write failed', error)
  })
}

/** Wait for every pending serialized write to settle. */
function flushPendingWrites(): Promise<void> {
  return Promise.allSettled([...writeChain.values()]).then(() => undefined)
}

/**
 * Write the newest content of every key whose write is queued or still
 * running, synchronously: `close` runs from `process.on('exit')`, where
 * nothing asynchronous completes. Outside of `exit` the queued writes still
 * run afterwards and write the same newest content again.
 */
function writePendingSync(): void {
  for (const write of new Map([...runningWrite, ...latestWrite]).values())
    write.runSync()
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const body = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks)
      resolve(body.toString('utf-8'))
    })
    req.on('error', reject)
  })
}

// The latest extraction of each file. Next compiles a module that both the
// server and the client graph import once per graph, with the same source,
// and in no guaranteed order. Re-running WASM for the second copy only
// rebuilds the same styles, so it answers from here instead. Keeping only the
// latest source per file bounds the cache by the project's file count and
// guarantees the sheet still holds exactly that source's styles. Each app
// keeps its own in its CoordinatorState, since each app has its own sheet.
interface CachedExtract {
  code: string
  relCssDir: string
  /** mtime and size of the files the extraction read through the resolver */
  dependencies: string
  output: ExtractOutputSnapshot
}

interface ThemeWatch {
  files: string[]
  stamp: string
  reload: () => string[]
}

/**
 * What changes when one of the files is edited, added or deleted: a theme
 * input, or a file an extraction read through the resolver.
 */
function fileStamp(files: string[] = []): string {
  return files
    .map((file) => {
      try {
        const stats = statSync(resolve(file))
        return `${stats.mtimeMs}:${stats.size}`
      } catch {
        return 'missing'
      }
    })
    .join('|')
}

function cachedExtract(
  state: CoordinatorState,
  filename: string,
  code: string,
  relCssDir: string,
): ExtractOutputSnapshot | undefined {
  const cached = state.transformCache.get(filename)
  return cached?.code === code &&
    cached.relCssDir === relCssDir &&
    cached.dependencies === fileStamp(cached.output.dependencies)
    ? cached.output
    : undefined
}

/** Register the app's theme again when one of its input files has changed. */
function refreshTheme(state: CoordinatorState): void {
  const { themeWatch } = state
  if (!themeWatch || fileStamp(themeWatch.files) === themeWatch.stamp) return
  // Every cached extraction of this app was made under the old theme. Even a
  // reload that throws may have changed the registered theme, so drop them
  // first.
  state.transformCache.clear()
  // A throwing reload keeps the old stamp, so the next request retries.
  const files = themeWatch.reload()
  state.themeWatch = { ...themeWatch, files, stamp: fileStamp(files) }
}

// Extraction tracking for waitForIdle.
//
// The CSS loader fetches the live sheet from `/css?waitForIdle=true`. In
// production builds the response of that call is what Turbopack bundles
// for the `devup-ui.css` module — there is no second chance. So waitForIdle
// must NOT resolve while there are still extractions in flight, or that
// have not yet started but will start soon.
//
// We track two complementary signals:
//   * activeExtractions / lastCompletedAt → are extractions currently happening?
//   * pendingExtractStarts → did anyone POST /extract that hasn't progressed
//     to `activeExtractions++` yet (e.g. still inside `await readBody(req)`)?
//
// IDLE_THRESHOLD_MS is increased so an early `/css` request — triggered by
// the first .tsx loader resolving its import graph before the rest of the
// route's files are processed — cannot resolve in the gap between two
// extraction batches. Empirically the gap between Turbopack extraction
// "waves" in a 64-route landing build can exceed the previous 500ms, which
// caused the snapshot to capture only the early routes' styles.
//
// Per-bucket completion tracking (deterministic replacement for waitForIdle on
// collapsed chunks).
//
// Single-importer collapse merges several source files into ONE shared CSS
// chunk (a "bucket"). That chunk is only complete once EVERY member file has
// been extracted. Turbopack, however, may request the chunk as soon as ONE
// member's import resolves. The old global idle heuristic guessed completion
// and dropped late members' atoms when extraction "waves" exceeded the idle
// threshold (flaky CI rendering). Instead we wait for the bucket's KNOWN
// members (from the canonical map) — no guessing, no extra extraction.
//
// Each coordinator keeps this tracking in a state of its own, so two apps in
// one process never count each other's extractions.
interface CoordinatorState {
  activeExtractions: number
  totalExtractions: number
  lastCompletedAt: number
  pendingExtractStarts: number
  idleThresholdMs: number
  quietMs: number
  maxWaitMs: number
  extractedFiles: Set<string>
  // Where each file the loaders posted lives, to notice the ones deleted since
  extractedSources: Map<string, string>
  // The latest extraction of each file, for this app's sheet only
  transformCache: Map<string, CachedExtract>
  fileNumToBucket: Map<number, string>
  bucketToMembers: Map<string, Set<string>>
  canonicalMap: Record<string, string>
  // Route-reachable runtime files the base sheet must wait for (cwd-relative
  // POSIX). When populated, base-css completion is deterministic; empty falls
  // back to the idle heuristic. See CoordinatorOptions.expectedBaseFiles.
  expectedBaseFiles: Set<string>
  // The files the app's theme was read from, under `next dev`
  themeWatch: ThemeWatch | undefined
}

function createState(options: CoordinatorOptions): CoordinatorState {
  // A warm Turbopack build can request numbered CSS before rerunning the
  // source loader. Waiting for all MDX here can occupy every loader worker.
  // Use the same bucket as /extract and still require all of its members.
  const fileNumToBucket = new Map<number, string>()
  for (const [file, output] of options.prewarmedOutputs ?? []) {
    if (!output.cssFile) continue
    const num = getFileNumByFilename(output.cssFile)
    if (num != null)
      fileNumToBucket.set(num, options.canonicalMap[file] ?? file)
  }
  return {
    activeExtractions: 0,
    totalExtractions: 0,
    lastCompletedAt: 0,
    pendingExtractStarts: 0,
    idleThresholdMs: options.idleThresholdMs ?? 2500,
    quietMs: options.quietMs ?? 10_000,
    maxWaitMs: options.maxWaitMs ?? 60_000,
    extractedFiles: new Set(options.prewarmedFiles),
    extractedSources: new Map(),
    transformCache: new Map(),
    fileNumToBucket,
    bucketToMembers: buildBucketToMembers(options.canonicalMap),
    canonicalMap: options.canonicalMap,
    expectedBaseFiles: new Set(options.expectedBaseFiles),
    themeWatch: options.theme && {
      ...options.theme,
      stamp: fileStamp(options.theme.files),
    },
  }
}

// Give-up signal for a wait whose known files never report. It only observes
// extraction traffic; it is NOT a Turbopack compilation-complete signal, so it
// ends the wait with an error, never with partial CSS. Production builds seed
// `extractedFiles` with their prewarmed route closure and never reach it.
function bundlerQuiet(state: CoordinatorState, now: number): boolean {
  return (
    state.totalExtractions > 0 &&
    state.activeExtractions === 0 &&
    state.pendingExtractStarts === 0 &&
    now - state.lastCompletedAt >= state.quietMs
  )
}

function baseFilesComplete(state: CoordinatorState): boolean {
  // Deterministic: the base sheet is complete once every route-reachable file
  // has been extracted by either the production prewarm or `/extract`.
  if (state.expectedBaseFiles.size === 0) return false
  for (const file of state.expectedBaseFiles) {
    if (!state.extractedFiles.has(file)) return false
  }
  return true
}

function missingFiles(
  state: CoordinatorState,
  files: Iterable<string>,
): string[] {
  return [...files].filter((file) => !state.extractedFiles.has(file))
}

/**
 * Why a `/css` wait could not prove its CSS complete. The CSS loader fails the
 * build with this message: Turbopack bundles the first `/css` answer as the
 * stylesheet, so partial CSS would ship class names without their rules.
 */
function incompleteCssError(
  target: string,
  reason: string,
  missing: string[],
): string {
  const files =
    missing.length > 0 ? ` Files not extracted: ${missing.join(', ')}.` : ''
  return `[devup-ui] coordinator: ${target} is incomplete (${reason}); refusing to serve partial CSS.${files}`
}

/** Resolves with an error message when the base sheet cannot be completed. */
function waitForBase(state: CoordinatorState): Promise<string | undefined> {
  const start = Date.now()
  return new Promise((resolve) => {
    const check = () => {
      const now = Date.now()
      if (now - start > state.maxWaitMs) {
        // Last-resort backstop (see waitForBucket). Never fires on a healthy
        // build: either every expected file extracts, or the idle fallback
        // resolves first.
        resolve(
          incompleteCssError(
            'base CSS',
            `not complete after ${state.maxWaitMs}ms`,
            missingFiles(state, state.expectedBaseFiles),
          ),
        )
        return
      }
      // Primary, deterministic path.
      if (baseFilesComplete(state)) {
        resolve(undefined)
        return
      }
      // Expected files stopped arriving. The Next plugin's production path
      // prewarms them and completes above, so this is a real gap.
      if (state.expectedBaseFiles.size > 0 && bundlerQuiet(state, now)) {
        resolve(
          incompleteCssError(
            'base CSS',
            `no extraction for ${state.quietMs}ms`,
            missingFiles(state, state.expectedBaseFiles),
          ),
        )
        return
      }
      // Fallback ONLY when no deterministic signal exists (no routes detected /
      // pre-pass failed -> expectedBaseFiles empty): the legacy idle heuristic.
      if (
        state.expectedBaseFiles.size === 0 &&
        state.totalExtractions > 0 &&
        state.activeExtractions === 0 &&
        state.pendingExtractStarts === 0 &&
        now - state.lastCompletedAt >= state.idleThresholdMs
      ) {
        resolve(undefined)
        return
      }
      setTimeout(check, 25)
    }
    check()
  })
}

function buildBucketToMembers(
  canonicalMap: Record<string, string>,
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const [member, bucket] of Object.entries(canonicalMap)) {
    // `@global` files contribute to the base sheet, not a numbered bucket.
    if (bucket === '@global') continue
    let members = map.get(bucket)
    if (!members) {
      // The bucket root is itself a member of its own chunk.
      members = new Set([bucket])
      map.set(bucket, members)
    }
    members.add(member)
  }
  return map
}

// Versioned per-file stylesheets (`next dev`, per-file CSS).
//
// Every file's stylesheet is the module `devup-ui.css?fileNum=N`, and those
// modules re-run only when `devup-ui.css` itself changes. So an edit used to
// rewrite that file after extracting, which re-ran the CSS loader of every
// stylesheet in the app once Turbopack's file watcher saw it. With many
// stylesheets the rules then reached the browser in a second update, after
// the markup naming them: slower, and unstyled in between.
//
// A file whose stylesheet holds its styles alone imports it as
// `devup-ui.css?fileNum=N&v=<version>` instead, where the version names the
// stylesheet's content when the file was extracted. New content is a new
// module, which Turbopack compiles in the same pass as the markup naming it.
//
// What a module's loader serves is always the live stylesheet, as before; the
// version only decides when Turbopack asks again. That stays right because
// the only things that change the stylesheet are: an extraction of that same
// file (which imports the new version, a new module), and changes every
// stylesheet shares (the theme, which the CSS loader depends on, and global
// rules, imports or deleted files, which still rewrite `devup-ui.css` and so
// re-run every module). The one gap is a module that read content other than
// its version names (a newer extraction landed first, or a shared change):
// Turbopack keeps that answer under the version's name. It is remembered, and
// an extraction that names that version again rewrites `devup-ui.css`, so the
// kept answer is read again before it is used.

/** The name of one content of a stylesheet. */
export function cssVersion(css: string): string {
  return createHash('sha256').update(css).digest('hex').slice(0, 16)
}

/** Whether the stylesheet of `filename` holds the styles of no other file. */
function ownsBucket(state: CoordinatorState, filename: string): boolean {
  const bucket = state.canonicalMap[filename] ?? filename
  return bucket === filename && !state.bucketToMembers.has(bucket)
}

/** Resolves with an error message when the bucket cannot be completed. */
function waitForBucket(
  state: CoordinatorState,
  bucket: string,
): Promise<string | undefined> {
  const { maxWaitMs, quietMs } = state
  const members = state.bucketToMembers.get(bucket) ?? new Set([bucket])
  const start = Date.now()
  return new Promise((resolve) => {
    const check = () => {
      const missing = missingFiles(state, members)
      if (missing.length === 0) {
        resolve(undefined)
        return
      }
      const now = Date.now()
      // Members stopped arriving. Quiet time alone cannot tell an erased
      // import from a later Turbopack wave, so serving now could drop a late
      // member's rules; production builds complete above via prewarming.
      if (bundlerQuiet(state, now)) {
        resolve(
          incompleteCssError(
            `bucket "${bucket}"`,
            `no extraction for ${quietMs}ms`,
            missing,
          ),
        )
        return
      }
      if (now - start > maxWaitMs) {
        // Last-resort backstop only — NOT the primary completion mechanism.
        // Fires only when extraction traffic never pauses for `quietMs`
        // within the whole window (a continuously busy build with a genuinely
        // missing member). Turbopack exposes no compilation-complete hook, so
        // a timer is the only available backstop against hanging forever.
        resolve(
          incompleteCssError(
            `bucket "${bucket}"`,
            `not complete after ${maxWaitMs}ms`,
            missing,
          ),
        )
        return
      }
      setTimeout(check, 25)
    }
    check()
  })
}

// One entry per Next app in this process, keyed by its resolved `distDir`. Each
// app keeps its own engine session, listener and tracking state, so a second
// app never closes the first one's coordinator or reads its sheet. Repeated
// config evaluations of the same app share the entry; it is released when the
// last coordinator started for it closes.
interface CoordinatorApp {
  key: string
  session: CompilerSession | null
  /** The shared engine `session` lives in. */
  engine: DevupWasm | null
  server: Server | null
  /** Stops what the handler of the listening coordinator watches */
  stop: (() => void) | null
  refs: number
}

const apps = new Map<string, CoordinatorApp>()

/** @internal The registry key of a `distDir`: absolute and normalized. */
export function coordinatorKey(distDir: string): string {
  const key = resolve(distDir)
  return process.platform === 'win32' ? key.toLowerCase() : key
}

function appFor(distDir: string): CoordinatorApp {
  const key = coordinatorKey(distDir)
  let app = apps.get(key)
  if (!app) {
    app = {
      key,
      session: null,
      engine: null,
      server: null,
      stop: null,
      refs: 0,
    }
    apps.set(key, app)
  }
  return app
}

/**
 * The engine of the app at `distDir`: one session of its own on the shared
 * `compiler`, opened on first use and kept until the app's last coordinator
 * closes. Run the app's setup and pass it to `startCoordinator` as `wasm`.
 */
export function openCoordinatorCompiler(
  distDir: string,
  compiler: DevupWasm,
): DevupWasm {
  const app = appFor(distDir)
  if (!app.session || app.engine !== compiler) {
    // A session lives in one engine: a re-evaluation on another engine
    // (`engine` option changed) starts over on that one
    app.session?.close()
    app.session = openCompilerSession(compiler)
    app.engine = compiler
  }
  return withModuleResolver(app.session.compiler)
}

function releaseApp(app: CoordinatorApp): void {
  app.refs--
  // Every coordinator started for the app has closed its own listener by now
  if (app.refs > 0) return
  app.session?.close()
  apps.delete(app.key)
}

/**
 * A coordinator whose app is not set up yet: `setup` runs once the caller has
 * returned, right after the coordinator starts listening and publishes its
 * port, or later as the options below say, but never after the first request
 * arrives. Every request waits for it, and answers with its error if it
 * throws.
 */
export interface PendingCoordinatorOptions {
  distDir: string
  coordinatorPortFile: string
  setup: () => CoordinatorOptions
  /**
   * Settles once what the setup reads is at hand: the setup runs after it,
   * whether it fulfils or rejects.
   */
  prepared?: Promise<unknown>
  /**
   * Run the setup once the event loop goes quiet (see `whenQuiet`) instead of
   * on its next turn, or at the first request if that comes first: `next dev`
   * starts its bundler on the same thread after the config returns, and the
   * setup would hold that up.
   */
  whenQuiet?: boolean
}

type RequestHandler = ((
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<void>) & {
  /** Stop watching what the handler watches */
  close?: () => void
}

/** Answer a request with the error its app's setup failed with. */
function failRequest(
  req: IncomingMessage,
  res: ServerResponse,
  error: unknown,
): void {
  // Nothing reads the body: let it drain so a kept-alive socket stays usable.
  req.resume()
  const message = error instanceof Error ? error.message : String(error)
  if (req.method === 'POST' && req.url === '/extract') {
    // The shape `/extract` answers its own errors with (see the loader).
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: message }))
    return
  }
  res.writeHead(500, { 'Content-Type': 'text/plain' })
  res.end(message)
}

export function startCoordinator(
  options: CoordinatorOptions | PendingCoordinatorOptions,
): {
  close: () => void
  /** Settles once the app is set up: rejects with the error its setup threw. */
  ready: Promise<void>
} {
  const app = appFor(options.distDir)
  // Next may evaluate its config more than once in the same process. Close the
  // app's previous listener before replacing it so its HTTP server and request
  // closure do not remain live for the rest of the build. Other apps' listeners
  // stay untouched.
  app.server?.close()
  app.stop?.()
  const { coordinatorPortFile } = options
  let closed = false

  let handler: Promise<RequestHandler>
  // Starts a pending setup now, if it has not started
  let startSetup = () => {}
  // Only the loaders reading the port file learn it (see `coordinator-auth`)
  const token = createCoordinatorToken()
  const coordinatorServer = createServer(async (req, res) => {
    const rejection = coordinatorRequestRejection(req, token)
    if (rejection !== undefined) {
      req.resume()
      res.writeHead(403, { 'Content-Type': 'text/plain' })
      res.end(`Forbidden: ${rejection}`)
      return
    }
    startSetup()
    let handle: RequestHandler
    try {
      handle = await handler
    } catch (error) {
      failRequest(req, res, error)
      return
    }
    await handle(req, res)
  })
  const listen = () => {
    coordinatorServer.listen(0, '127.0.0.1', () => {
      const addr = coordinatorServer.address()
      if (addr && typeof addr !== 'string') {
        // Readable by this user only (POSIX; Windows ignores the mode)
        writeFileSync(
          coordinatorPortFile,
          formatPortFile(addr.port, process.pid, token),
          { encoding: 'utf-8', mode: 0o600 },
        )
      }
    })
  }
  if ('setup' in options) {
    // Listening loads `node:dns`, so it waits for the caller as well. The
    // port file is written before the setup runs: loaders give up on a port
    // file that stays missing, while they wait for any setup.
    setImmediate(() => {
      if (!closed && app.server === coordinatorServer) listen()
    })
    const { prepared, setup, whenQuiet: quiet = false } = options
    handler = new Promise((resolve, reject) => {
      let started = false
      let stopWaiting = () => {}
      startSetup = () => {
        if (started) return
        started = true
        stopWaiting()
        try {
          resolve(createRequestHandler(setup()))
        } catch (error) {
          reject(error)
        }
      }
      const wait = () => {
        if (started) return
        stopWaiting = quiet ? whenQuiet(startSetup) : nextTurn(startSetup)
      }
      if (prepared) void prepared.then(wait, wait)
      else wait()
    })
  } else {
    handler = Promise.resolve(createRequestHandler(options))
    listen()
  }
  const ready = handler.then(() => undefined)
  // Each request reports a failed setup itself (see `failRequest`), and the
  // caller of a pending setup through `ready`: neither goes unhandled.
  ready.catch(() => {})

  const stop = () => {
    void handler.then(
      (handle) => handle.close?.(),
      () => {},
    )
  }
  app.server = coordinatorServer
  app.stop = stop
  app.refs++

  return {
    ready,
    close: () => {
      coordinatorServer.close()
      if (closed) return
      closed = true
      stop()
      if (app.server === coordinatorServer) {
        app.server = null
        app.stop = null
        removeOwnPortFile(coordinatorPortFile)
      }
      // The last CSS and state on disk must hold the final sheet, though
      // `close` cannot await the writes still pending
      writePendingSync()
      releaseApp(app)
    },
  }
}

/**
 * Check siblings together on each edit. Only regular files count as hits:
 * links, aliases, unreadable directories and unlisted names still need
 * existsSync. Bound the scan even for a few imports in a huge directory.
 */
function regularSiblings(
  sources: Map<string, string>,
  sparse: Set<string>,
): Map<string, Set<string>> {
  const files = new Map<string, Set<string>>()
  const threshold = 8
  if (sources.size < threshold) return files
  const counts = new Map<string, number>()
  for (const path of sources.values()) {
    const dir = dirname(path)
    counts.set(dir, (counts.get(dir) ?? 0) + 1)
  }
  for (const [dir, count] of counts) {
    if (count < threshold || sparse.has(dir)) continue
    try {
      const entries = opendirSync(dir)
      const names = new Set<string>()
      try {
        for (let i = 0; i < count * 2; i++) {
          const entry = entries.readSync()
          if (!entry) break
          if (entry.isFile()) names.add(entry.name)
        }
      } finally {
        entries.closeSync()
      }
      files.set(dir, names)
      // The first hit below clears this hint. If there is none, fall back
      // to individual checks until another source joins the graph.
      sparse.add(dir)
    } catch {
      // A directory can disappear or be searchable but not listable.
    }
  }
  return files
}

/** The requests of a coordinator whose app is set up. */
function createRequestHandler(options: CoordinatorOptions): RequestHandler {
  const {
    wasm,
    package: libPackage,
    cssDir,
    singleCss,
    sheetFile,
    classMapFile,
    fileMapFile,
    importAliases,
  } = options
  const {
    codeExtract,
    codeExtractWithoutSourceMap,
    exportClassMap,
    exportFileMap,
    exportSheet,
    getCss,
    removeFile,
  } = wasm
  const prewarmedOutputs = options.prewarmedOutputs ?? new Map()
  const extract =
    options.sourceMap === false ? codeExtractWithoutSourceMap : codeExtract

  const persist = createStatePersister([sheetFile, classMapFile, fileMapFile])
  const state = createState(options)
  const { extractedFiles, extractedSources, fileNumToBucket, transformCache } =
    state
  const versionCss = options.versionCss === true && !singleCss
  const persistInBackground = options.persistInBackground === true
  // `${fileNum}:${version}` of each versioned module that was served other
  // content than its version names (see `cssVersion`)
  const mismatchedVersions = new Set<string>()

  // In watch mode a re-extracted importer can signal a deletion. In a
  // one-shot build Turbopack can request the same module for multiple
  // targets, and setup already pruned deleted files from the restored sheet.
  const watch = options.watch !== false
  const sparse = new Set<string>()
  const removeDeletedSources = (droppedByPlan: boolean) => {
    let removed = false
    const regular = regularSiblings(extractedSources, sparse)
    for (const [filename, resourcePath] of extractedSources) {
      const dir = dirname(resourcePath)
      if (regular.get(dir)?.has(basename(resourcePath))) {
        sparse.delete(dir)
        continue
      }
      if (existsSync(resourcePath)) continue
      extractedSources.delete(filename)
      // Its styles leave the sheet, so the same source must extract again.
      transformCache.delete(filename)
      if (!droppedByPlan && removeFile(filename)) removed = true
    }
    return removed
  }
  const refreshStyles = (writes: Promise<void>[]) => {
    writes.push(
      safeWrite(
        join(cssDir, 'devup-ui.css'),
        `${getCss(null, false)}\n/* ${Date.now()} */`,
      ),
      persist([exportSheet(), exportClassMap(), exportFileMap()]),
    )
  }

  const structure =
    options.structure && createStructureTracker(options.structure)
  const stampDir = options.structure?.stampDir
  let stamps = 0
  /**
   * After the structure was planned again: extract under the new plan the
   * files whose extraction it changed (but `current`, extracting now), keep
   * the state it changed and re-read every stylesheet.
   */
  const replanned = (affected: Set<string>, current?: string) => {
    const canonicalMap = structure!.canonicalMap
    state.canonicalMap = canonicalMap
    state.bucketToMembers = buildBucketToMembers(canonicalMap)
    const writes: Promise<void>[] = []
    // The plan dropped the styles of the files deleted since
    removeDeletedSources(true)
    for (const filename of affected) {
      transformCache.delete(filename)
      // Its loader depends on the stamp: Turbopack runs it again
      if (filename !== current && extractedSources.has(filename))
        writes.push(
          safeWrite(
            stampFile(stampDir!, filename),
            `${Date.now()}-${++stamps}`,
          ),
        )
    }
    refreshStyles(writes)
    return writes
  }
  const stopWatching =
    options.structure &&
    watchSources(options.structure.root, options.structure.ignore, (paths) => {
      try {
        const affected = structure!.changed(paths)
        if (affected)
          void Promise.all(replanned(affected)).catch((error: unknown) =>
            console.warn(error),
          )
      } catch (error) {
        console.warn(error)
      }
    })

  let snapshot: Buffer | undefined
  const handle: RequestHandler = async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`)

    // A completed production sheet already owns these modules and their CSS
    // buckets. Other builds must report each extraction to the coordinator.
    if (req.method === 'GET' && url.pathname === '/prewarm') {
      snapshot ??= gzipSync(
        !watch &&
          !structure &&
          !options.theme &&
          !versionCss &&
          options.sourceMap === false &&
          baseFilesComplete(state)
          ? workerSnapshot(prewarmedOutputs, singleCss)
          : '[]',
        { level: 1 },
      )
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
        'Cache-Control': 'no-store',
      })
      res.end(snapshot)
      return
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      res.end('ok')
      return
    }

    if (req.method === 'GET' && url.pathname === '/css') {
      const cssStartedAt = profileStart()
      const fileNumParam = url.searchParams.get('fileNum')
      const importMainCss = url.searchParams.get('importMainCss') === 'true'
      const shouldWait = url.searchParams.get('waitForIdle') === 'true'
      const fileNum = fileNumParam != null ? parseInt(fileNumParam) : undefined

      try {
        refreshTheme(state)
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'text/plain' })
        res.end(error instanceof Error ? error.message : String(error))
        return
      }

      if (shouldWait) {
        const incomplete =
          fileNum != null && fileNumToBucket.has(fileNum)
            ? // Deterministic: block until every member of this collapsed
              // bucket has been extracted, then serve the complete chunk.
              await waitForBucket(state, fileNumToBucket.get(fileNum)!)
            : // Base css (no fileNum) or a bucket no member has reported yet:
              // wait for the deterministic route-reachable file set (idle
              // fallback only when that set is unavailable).
              await waitForBase(state)
        if (incomplete !== undefined) {
          // Only builds wait (`next dev` never asks to), and a build bundles
          // this answer as its stylesheet: fail it rather than ship gaps.
          res.writeHead(500, { 'Content-Type': 'text/plain' })
          res.end(incomplete)
          reportProfile('coordinator.css', {
            durationMs: elapsedMs(cssStartedAt),
            fileNum,
            incomplete: true,
            waitForIdle: shouldWait,
          })
          return
        }
      }

      const css = getCss(fileNum ?? null, importMainCss)
      const version = url.searchParams.get('v')
      if (version !== null && cssVersion(css) !== version) {
        mismatchedVersions.add(`${fileNum}:${version}`)
      }
      res.writeHead(200, { 'Content-Type': 'text/css' })
      res.end(css)
      reportProfile('coordinator.css', {
        durationMs: elapsedMs(cssStartedAt),
        fileNum,
        waitForIdle: shouldWait,
      })
      return
    }

    if (req.method === 'POST' && url.pathname === '/extract') {
      const requestStartedAt = profileStart()
      // Reserve a "start slot" before yielding on `await readBody`. Without
      // this counter, `waitForIdle` could observe activeExtractions=0 in the
      // window between the request hitting this handler and `activeExtractions++`
      // below — making it falsely conclude the build is idle even though
      // more extractions are imminent.
      state.pendingExtractStarts++
      let promotedToActive = false
      let extractedFilename: string | undefined
      try {
        const bodyStartedAt = profileStart()
        const body = JSON.parse(await readBody(req))
        const bodyDurationMs = elapsedMs(bodyStartedAt)
        state.activeExtractions++
        state.pendingExtractStarts--
        promotedToActive = true
        const { filename, code, resourcePath } = body as {
          filename: string
          code: string
          resourcePath: string
        }
        extractedFilename = filename
        refreshTheme(state)
        // What the plan read of the file changed: plan again before it
        // extracts, as a fresh start plans before any loader runs
        const affected = structure?.check(filename, code)
        const replanWrites = affected ? replanned(affected, filename) : []
        structure?.extracted(filename)
        let checkForDeletes = false
        if (watch) {
          const previous = extractedSources.get(filename)
          // Replanning just checked all the previous paths in this same turn.
          // A changed resource path has not been checked yet.
          if (previous === undefined) sparse.clear()
          else checkForDeletes = !affected || previous !== resourcePath
          extractedSources.set(filename, resourcePath)
        }

        let relCssDir = relative(dirname(resourcePath), cssDir).replaceAll(
          '\\',
          '/',
        )
        if (!relCssDir.startsWith('./')) relCssDir = `./${relCssDir}`

        // The production prewarm exists to make the CSS snapshot complete
        // before Turbopack requests it. The generated CSS is already in that
        // snapshot, so re-running WASM here is pure work in either CSS mode.
        // Require exact source equality because Turbopack may hand a loader
        // code modified by an earlier transform.
        const prewarmed = prewarmedOutputs.get(filename)
        const extractStartedAt = profileStart()
        const cached =
          prewarmed?.source === code
            ? prewarmed
            : cachedExtract(state, filename, code, relCssDir)
        const cacheHit = cached !== undefined
        const versionBucket = versionCss && ownsBucket(state, filename)
        let result: ExtractOutputSnapshot
        if (cached) {
          result = cached
        } else {
          // Whatever the engine kept of an earlier source is gone if this throws.
          transformCache.delete(filename)
          result = takeExtractOutput(
            extract(
              filename,
              code,
              libPackage,
              relCssDir,
              singleCss,
              false,
              true,
              importAliases,
            ),
            versionBucket ? 'unversioned' : !singleCss,
          )
          transformCache.set(filename, {
            code,
            relCssDir,
            dependencies: fileStamp(result.dependencies),
            output: result,
          })
        }
        const extractDurationMs = elapsedMs(extractStartedAt)

        // A file owning its stylesheet imports it under the name of its
        // content (see `cssVersion`).
        const fileNum = result.cssFile
          ? getFileNumByFilename(result.cssFile)
          : null
        const fileCss =
          versionBucket && fileNum != null ? getCss(fileNum, true) : undefined
        const version = fileCss === undefined ? undefined : cssVersion(fileCss)
        // Turbopack keeps what a module of this version was served under its
        // name; if that was other content, it must read the module again.
        const servedOtherContent =
          version !== undefined &&
          mismatchedVersions.delete(`${fileNum}:${version}`)
        // When singleCss=false, rewrite per-file CSS imports so Turbopack can resolve them.
        // Instead of importing "devup-ui-79.css" (which doesn't exist as a resolvable module),
        // rewrite to "devup-ui.css?fileNum=79" — the placeholder file exists and the query
        // makes each import a unique module for Turbopack.
        const transformedCode =
          singleCss || !result.code
            ? result.code
            : rewriteCssImports(result.code, fileNum, version)

        const snapshotStartedAt = profileStart()
        let classMapSnapshotBytes: number | undefined
        let classMapSnapshotMs: number | undefined
        let cssSnapshotBytes: number | undefined
        let cssSnapshotMs: number | undefined
        let fileMapSnapshotBytes: number | undefined
        let fileMapSnapshotMs: number | undefined
        let sheetSnapshotBytes: number | undefined
        let sheetSnapshotMs: number | undefined
        const promises: Promise<void>[] = replanWrites
        if (checkForDeletes && removeDeletedSources(false))
          refreshStyles(promises)

        // Rewriting devup-ui.css re-runs the CSS loader of every stylesheet
        let baseWritten = false
        const writeBaseCss = () => {
          const cssStartedAt =
            snapshotStartedAt === undefined ? undefined : performance.now()
          const css = `${getCss(null, false)}\n/* ${Date.now()} */`
          const cssDurationMs =
            cssStartedAt === undefined ? undefined : elapsedMs(cssStartedAt)
          if (cssDurationMs !== undefined) {
            cssSnapshotMs = (cssSnapshotMs ?? 0) + cssDurationMs
            cssSnapshotBytes = (cssSnapshotBytes ?? 0) + Buffer.byteLength(css)
          }
          promises.push(safeWrite(join(cssDir, 'devup-ui.css'), css))
          baseWritten = true
        }

        if (!cacheHit && result.updatedBaseStyle) writeBaseCss()

        if (fileNum != null) {
          // Record this bucket's fileNum -> canonical bucket path so /css can
          // wait for the bucket's members before serving it.
          fileNumToBucket.set(fileNum, state.canonicalMap[filename] ?? filename)
        }

        if (!cacheHit && result.cssFile) {
          const cssStartedAt =
            snapshotStartedAt === undefined ? undefined : performance.now()
          const css = fileCss ?? getCss(fileNum, true)
          const cssDurationMs =
            cssStartedAt === undefined ? undefined : elapsedMs(cssStartedAt)
          if (cssDurationMs !== undefined) {
            cssSnapshotMs = (cssSnapshotMs ?? 0) + cssDurationMs
            cssSnapshotBytes = (cssSnapshotBytes ?? 0) + Buffer.byteLength(css)
          }

          const sheetStartedAt =
            snapshotStartedAt === undefined ? undefined : performance.now()
          const sheet = exportSheet()
          sheetSnapshotMs =
            sheetStartedAt === undefined ? undefined : elapsedMs(sheetStartedAt)
          if (snapshotStartedAt !== undefined) {
            sheetSnapshotBytes = Buffer.byteLength(sheet)
          }

          const classMapStartedAt =
            snapshotStartedAt === undefined ? undefined : performance.now()
          const classMap = exportClassMap()
          classMapSnapshotMs =
            classMapStartedAt === undefined
              ? undefined
              : elapsedMs(classMapStartedAt)
          if (snapshotStartedAt !== undefined) {
            classMapSnapshotBytes = Buffer.byteLength(classMap)
          }

          const fileMapStartedAt =
            snapshotStartedAt === undefined ? undefined : performance.now()
          const fileMap = exportFileMap()
          fileMapSnapshotMs =
            fileMapStartedAt === undefined
              ? undefined
              : elapsedMs(fileMapStartedAt)
          if (snapshotStartedAt !== undefined) {
            fileMapSnapshotBytes = Buffer.byteLength(fileMap)
          }
          const cssName = basename(result.cssFile)
          const cssWrite = safeWrite(join(cssDir, cssName), css)
          const stateWrite = persist([sheet, classMap, fileMap])
          if (persistInBackground) {
            // With one stylesheet, its file is `devup-ui.css`, which
            // Turbopack watches
            if (cssName === 'devup-ui.css') promises.push(cssWrite)
            else inBackground(cssWrite)
            inBackground(stateWrite)
          } else promises.push(cssWrite, stateWrite)

          // In non-singleCss mode, imports are rewritten from devup-ui-N.css to
          // devup-ui.css?fileNum=N. Turbopack watches devup-ui.css for all
          // these modules, but above we only write devup-ui-N.css. Without
          // updating devup-ui.css, Turbopack never re-runs the css-loader and
          // new CSS rules are invisible to the browser. A versioned import
          // names a new module instead, which Turbopack compiles anyway.
          // When updatedBaseStyle is true, devup-ui.css is already written above.
          if (
            !singleCss &&
            !result.updatedBaseStyle &&
            result.css != null &&
            version === undefined
          ) {
            writeBaseCss()
          }
        }

        if (servedOtherContent && !baseWritten) writeBaseCss()

        const snapshotDurationMs = elapsedMs(snapshotStartedAt)
        const writeStartedAt = profileStart()
        if (promises.length) await Promise.all(promises)

        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            code: transformedCode,
            map: result.map,
            cssFile: result.cssFile,
            updatedBaseStyle: result.updatedBaseStyle,
            // A new plan runs the loader again through its stamp
            dependencies:
              stampDir === undefined
                ? result.dependencies
                : [
                    ...(result.dependencies ?? []),
                    stampFile(stampDir, filename),
                  ],
          }),
        )
        reportProfile('coordinator.extract', {
          bodyMs: bodyDurationMs,
          cacheHit,
          classMapSnapshotBytes,
          classMapSnapshotMs,
          cssSnapshotBytes,
          cssSnapshotMs,
          durationMs: elapsedMs(requestStartedAt),
          extractMs: extractDurationMs,
          fileMapSnapshotBytes,
          fileMapSnapshotMs,
          filename,
          sheetSnapshotBytes,
          sheetSnapshotMs,
          sourceBytes:
            requestStartedAt === undefined
              ? undefined
              : Buffer.byteLength(code),
          scheduledWrites: promises.length,
          snapshotMs: snapshotDurationMs,
          writeMs: elapsedMs(writeStartedAt),
        })
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
          }),
        )
      } finally {
        if (promotedToActive) {
          state.activeExtractions--
        } else {
          // readBody/JSON.parse threw before we promoted to active, so the
          // pending slot is still ours to release.
          state.pendingExtractStarts--
        }
        // Mark the file processed (success OR failure) so per-bucket waiters
        // never hang on a file that errored — fail open, like the idle path.
        if (extractedFilename != null) extractedFiles.add(extractedFilename)
        state.totalExtractions++
        state.lastCompletedAt = Date.now()
      }
      return
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not Found')
  }
  return Object.assign(handle, { close: () => stopWatching?.() })
}

/** @internal Wait for every pending serialized write to settle. */
export const flushCoordinatorWrites = (): Promise<void> => flushPendingWrites()

/** @internal Reset coordinator state for testing purposes only */
export const resetCoordinator = () => {
  for (const app of apps.values()) {
    app.server?.close()
    app.session?.close()
  }
  apps.clear()
  writeChain.clear()
  latestWrite.clear()
  runningWrite.clear()
}
