import { relative } from 'node:path'

import { readSource, type StaticImportGraph } from '@devup-ui/plugin-utils'

/**
 * Packages a file may import and still be left out of the Turbopack loader:
 * none of them hands Devup UI on, so the extractor reads nothing in them.
 */
const PLAIN_PACKAGES = [
  'react',
  'react-dom',
  'next',
  'server-only',
  'client-only',
]

/** Imports that load no module the extractor reads: styles, data and media */
const ASSET_IMPORT =
  /\.(?:css|scss|sass|less|json|svg|png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|eot|mp4|webm|mp3|wav|txt)(?:\?.*)?$/

/**
 * What in a file's own text makes the extractor read it beyond its imports: a
 * JSX pragma, a `css` prop, `withComponent`.
 */
const READ_TEXT = /@jsx|\bcss\s*=|withComponent/

/**
 * Whether a module can hand on a binding it imports, which the extractor
 * follows through barrels: an export list or `export *`, `export default` of a
 * name, an exported variable set to a name, destructured or declared beside
 * another, TypeScript's `export =`/`export import`, or CommonJS exports. A
 * superset of what it follows; `export function`, `export class` and exported
 * variables set to anything else hand on only what they declare.
 */
const PASSES_ON = new RegExp(
  [
    String.raw`\bexport\s*(?:\*|\{|=|import\b)`,
    String.raw`\bexport\s+default\s*(?:\/[*/]|\(*[\w$.]+\)*\s*(?:;|$))`,
    String.raw`\bexport\s+(?:const|let|var)\s+[\w$]+\s*(?::[^=\n]+)?=\s*\(*[\w$.]+\)*\s*(?:;|$)`,
    String.raw`\bexport\s+(?:const|let|var)\s*[{[]`,
    String.raw`\bexport\s+(?:const|let|var)\b[^\n]*(?:,|\/[*/])`,
    String.raw`\bmodule\.exports\b|\bexports\.`,
  ].join('|'),
  'm',
)

function isPlainPackage(specifier: string): boolean {
  return (
    specifier.startsWith('node:') ||
    PLAIN_PACKAGES.some(
      (name) => specifier === name || specifier.startsWith(`${name}/`),
    )
  )
}

export interface CollectUnchangedFilesOptions {
  cwd: string
  graph: StaticImportGraph
  /** What a file the extractor changes mentions (see `extractedNeedles`) */
  needles: readonly string[]
  /** The import aliases the extractor runs with */
  importAliases: object
}

/**
 * The files of `graph` the extractor is certain to leave as they are, so a
 * production Turbopack build needs no loader for them; cwd-relative POSIX
 * paths, sorted.
 *
 * A file qualifies only when nothing about it can make the extractor change
 * it: it mentions no package the build extracts, nothing in its text has the
 * extractor read it anyway, and every module it imports is either a plain
 * package, an asset, or a project file that cannot hand Devup UI on through
 * any chain of re-exports. Anything the graph cannot tell keeps the loader.
 */
export function collectUnchangedFiles({
  cwd,
  graph,
  needles,
  importAliases,
}: CollectUnchangedFilesOptions): string[] {
  // Every JSX file is compiled when the project builds JSX with Emotion
  const emotionJsx =
    '@emotion/react' in importAliases &&
    '@emotion/react/jsx-runtime' in importAliases
  const passing = new Set<string>()
  const reexports = new Set<string>()
  const candidates = new Set<string>()
  for (const file of graph.files) {
    let code: string
    try {
      code = readSource(file)
    } catch {
      // We cannot rule out a re-export from a missing source.
      passing.add(file)
      continue
    }
    const passesOn = PASSES_ON.test(code)
    if (needles.some((needle) => code.includes(needle))) {
      if (passesOn) passing.add(file)
      continue
    }
    // A module can re-export a binding even if it needs the loader itself.
    if (passesOn) reexports.add(file)
    if (
      READ_TEXT.test(code) ||
      (emotionJsx && /\.[jt]sx$/.test(file)) ||
      /\.css\.[jt]s$/.test(file) ||
      [...(graph.externalImports?.get(file) ?? [])].some(
        (specifier) => !isPlainPackage(specifier),
      ) ||
      [...(graph.unresolvedImports?.get(file) ?? [])].some(
        (specifier) => !ASSET_IMPORT.test(specifier),
      )
    )
      continue
    candidates.add(file)
  }

  if (passing.size > 0) {
    // The graph already indexes static importers. Add the reverse edges for
    // dynamic imports only when there is a binding to follow.
    const lazyImporters = new Map<string, string[]>()
    for (const [file, targets] of graph.dynamicImports) {
      for (const target of targets) {
        const importers = lazyImporters.get(target)
        if (importers) importers.push(file)
        else lazyImporters.set(target, [file])
      }
    }
    const visit = (file: string) => {
      candidates.delete(file)
      if (reexports.has(file)) passing.add(file)
    }
    // Set iteration visits each newly reached barrel once, even in cycles.
    for (const file of passing) {
      graph.staticImporters.get(file)?.forEach(visit)
      lazyImporters.get(file)?.forEach(visit)
    }
  }
  return Array.from(candidates, (file) =>
    relative(cwd, file).replaceAll('\\', '/'),
  ).sort()
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Matches `files` (paths relative to `cwd`, POSIX) and nothing else, with
 * either separator. Turbopack gives a path relative to its root, which can
 * be any directory holding the project (a workspace root, say), so the
 * project's path may lead it from any of its ancestors on.
 */
export function createUnchangedFilesRegex(
  cwd: string,
  files: readonly string[],
): RegExp {
  const separator = '[\\\\/]'
  const path = (posix: string) =>
    posix.split('/').map(escapeRegExp).join(separator)
  const project = cwd
    .split(/[\\/]/)
    .filter(Boolean)
    .reduce(
      (inner, segment) => `(?:${inner}${escapeRegExp(segment)}${separator})?`,
      '',
    )
  return new RegExp(`^${separator}?${project}(?:${files.map(path).join('|')})$`)
}

/** What extracting a file the loader is skipped for gave in the prewarm */
export interface SkippedFileOutput {
  filename: string
  source: string
  /** The extracted code */
  code: string
}

/**
 * Throw when the prewarm changed a file the Turbopack loader was skipped for:
 * Turbopack would compile its source as written, without the classes and
 * stylesheet import extracting gives it.
 */
export function assertSkippedFilesUnchanged(
  outputs: readonly SkippedFileOutput[],
): void {
  const changed = outputs
    .filter(({ source, code }) => code !== source)
    .map(({ filename }) => filename)
  if (changed.length === 0) return
  throw new Error(
    `${changed.join(', ')} ${changed.length === 1 ? 'needs' : 'need'} the Devup UI loader, but the build left ${changed.length === 1 ? 'it' : 'them'} out of it: the import graph found no Devup UI in ${changed.length === 1 ? 'it' : 'them'}, yet extracting ${changed.length === 1 ? 'it changes it' : 'them changes them'}. Nothing was emitted with missing styles. Set DEVUP_UI_TURBOPACK_SKIP=0 to run the loader on every file, and please report this at https://github.com/dev-five-git/devup-ui/issues.`,
  )
}
