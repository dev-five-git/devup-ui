import { existsSync } from 'node:fs'
import { extname, isAbsolute, relative, resolve } from 'node:path'

import {
  createModuleResolver,
  isRuntimePackage,
  parseImports,
  readSource,
  SOURCE_FILE_REGEX,
  type StaticImportGraph,
} from '@devup-ui/plugin-utils'
import type { DevupCompiler } from '@devup-ui/plugin-utils/types'

function packageNameFromSpecifier(specifier: string): string | undefined {
  if (specifier.startsWith('#') || specifier.startsWith('node:')) {
    return undefined
  }

  const [first, second] = specifier.split('/')
  if (!first) return undefined
  if (!first.startsWith('@')) return first
  return second ? `${first}/${second}` : undefined
}

function isPrewarmPackage(
  packageName: string,
  libPackage: string,
  include: string[],
): boolean {
  const configuredPackage = packageNameFromSpecifier(libPackage)
  return (
    packageName.startsWith('@devup-ui/') ||
    packageName.startsWith('@devup-editor/') ||
    packageName === configuredPackage ||
    include.some(
      (included) => packageName === packageNameFromSpecifier(included),
    )
  )
}

function preferEsmFile(filename: string): string {
  if (extname(filename) !== '.cjs') return filename
  const esmFilename = `${filename.slice(0, -4)}.mjs`
  return existsSync(esmFilename) ? esmFilename : filename
}

function toKey(cwd: string, filename: string): string {
  return relative(cwd, resolve(cwd, filename)).replaceAll('\\', '/')
}

export interface CollectProductionPrewarmFilesOptions {
  cwd: string
  graph: StaticImportGraph
  expectedBaseFiles: string[]
  libPackage: string
  include: string[]
}

/**
 * Build the complete deterministic production extraction set before a bundler
 * requests its first CSS module.
 *
 * `computeCompiledFiles` is intentionally route-aware, but a bundler can also
 * compile files hidden behind template imports / MDX and package entries that
 * live outside `srcDir`. Prewarming every extractable source file plus the
 * external package closures accepted by the loader makes the first snapshot
 * independent of Turbopack scheduling. Per-file mode still only imports chunks
 * that the bundler reaches; single-CSS mode intentionally contains the whole
 * application stylesheet.
 */
export function collectProductionPrewarmFiles({
  cwd,
  graph,
  expectedBaseFiles,
  libPackage,
  include,
}: CollectProductionPrewarmFilesOptions): string[] {
  const resolvedCwd = resolve(cwd)
  const files = new Set<string>()
  for (const filename of graph.files) {
    files.add(toKey(resolvedCwd, filename))
  }
  // Route closures normally use the same cwd-relative keys as the graph.
  // Only normalize entries not already covered by the scan.
  for (const filename of expectedBaseFiles) {
    if (!files.has(filename)) files.add(toKey(resolvedCwd, filename))
  }

  let resolveModule: ReturnType<typeof createModuleResolver> | undefined
  const visited = new Set<string>()
  const queue: { importer: string; specifier: string }[] = []
  // A source-only app can have hundreds of imports of the runtime itself.
  // None requires resolving or reading a package entry.
  for (const [importer, specifiers] of graph.externalImports ?? []) {
    for (const specifier of specifiers) {
      if (!isRuntimePackage(specifier)) queue.push({ importer, specifier })
    }
  }
  for (const { importer, specifier } of queue) {
    const local = specifier.startsWith('.') || isAbsolute(specifier)
    if (!local) {
      const packageName = packageNameFromSpecifier(specifier)
      if (!packageName || !isPrewarmPackage(packageName, libPackage, include))
        continue
    }
    resolveModule ??= createModuleResolver({ cwd: resolvedCwd })
    const module = resolveModule(specifier, importer)
    if (!module) continue
    const filename = preferEsmFile(module.path)
    if (!SOURCE_FILE_REGEX.test(filename) || visited.has(filename)) continue
    visited.add(filename)
    files.add(toKey(resolvedCwd, filename))
    const source = filename === module.path ? module.code : readSource(filename)
    for (const imported of parseImports(filename, source)) {
      if (!isRuntimePackage(imported.specifier))
        queue.push({ importer: filename, specifier: imported.specifier })
    }
  }

  return [...files].sort()
}

/** A production prewarm source: its key, its code and the CSS directory it imports from. */
export interface PrewarmSource {
  filename: string
  code: string
  cssDir: string
}

/** What extracting a prewarm source gave: its output, or what it threw. */
export type PrewarmResult =
  { output: ReturnType<DevupCompiler['codeExtract']> } | { error: unknown }

export interface ExtractPrewarmSourcesOptions {
  libPackage: string
  singleCss: boolean
  importAliases: Record<string, string | null>
  sourceMap: boolean
}

/**
 * Extract the prewarm sources as the loader does, one after another in their
 * order. An engine that extracts a batch on worker threads does it at once:
 * its outputs and stylesheet are those of extracting one by one.
 */
export function extractPrewarmSources(
  compiler: Pick<
    DevupCompiler,
    'codeExtract' | 'codeExtractWithoutSourceMap' | 'extractBatch'
  >,
  sources: readonly PrewarmSource[],
  {
    libPackage,
    singleCss,
    importAliases,
    sourceMap,
  }: ExtractPrewarmSourcesOptions,
): PrewarmResult[] {
  if (compiler.extractBatch) {
    return compiler
      .extractBatch(
        sources.map(({ filename, code, cssDir }) => [filename, code, cssDir]),
        libPackage,
        singleCss,
        false,
        true,
        importAliases,
        sourceMap,
      )
      .map((result) =>
        result instanceof Error ? { error: result } : { output: result },
      )
  }
  const extract = sourceMap
    ? compiler.codeExtract
    : compiler.codeExtractWithoutSourceMap
  return sources.map(({ filename, code, cssDir }) => {
    try {
      return {
        output: extract(
          filename,
          code,
          libPackage,
          cssDir,
          singleCss,
          false,
          true,
          importAliases,
        ),
      }
    } catch (error) {
      return { error }
    }
  })
}
