import { existsSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { listSourceFiles } from './import-graph'
import { readSource } from './source-cache'

export interface CollectNumberedFilesOptions {
  /** Directories holding the project's own source files */
  roots: string[]
  /** MDX under the project roots, in root order, excluding included packages */
  onProjectMdxFiles?: (files: string[]) => void
  /** Packages whose source the build extracts too (the `include` option) */
  include?: string[]
  cwd?: string
  /**
   * Only files whose text contains one of these are numbered, so files the
   * build never extracts do not take numbers (and lengthen class prefixes)
   */
  needles?: string[]
  /** Alias keys enabling importless project JSX, matched against the engine ID. */
  readonly importAliases?: object
  /** The name the plugin extracts a file under, given its absolute path */
  toId?: (path: string) => string
}

/** Whether the text of the file contains one of the needles */
function usesAny(file: string, needles: string[]): boolean {
  const text = readSource(file)
  return needles.some((needle) => text.includes(needle))
}

/** Match the extractor's project-wide Emotion JSX policy, including null alias values. */
export function isProjectJsx(filename: string, importAliases: object): boolean {
  return (
    (filename.endsWith('.tsx') || filename.endsWith('.jsx')) &&
    Object.hasOwn(importAliases, '@emotion/react') &&
    Object.hasOwn(importAliases, '@emotion/react/jsx-runtime')
  )
}

/** Where an included package lives, found the way the bundler finds it. */
export function findPackageDir(cwd: string, name: string): string | undefined {
  let dir = resolve(cwd)
  for (;;) {
    const candidate = join(dir, 'node_modules', name)
    if (existsSync(candidate)) return realpathSync(candidate)
    const parent = resolve(dir, '..')
    if (parent === dir) return undefined
    dir = parent
  }
}

/**
 * Every file the build can extract, as the names the plugin extracts them
 * under: the project's source, then the source of each included package. The
 * list is the same on every run for the same files, and the engine numbers it
 * in path order, so file numbers (and the class prefixes they make) do not
 * depend on which file a bundler worker reaches first.
 */
export function collectNumberedFiles({
  roots,
  onProjectMdxFiles,
  include = [],
  cwd = process.cwd(),
  needles,
  importAliases = {},
  toId = (path) => path.replaceAll('\\', '/'),
}: CollectNumberedFilesOptions): string[] {
  const directories = [
    ...roots,
    ...include
      .map((name) => findPackageDir(cwd, name))
      .filter((dir): dir is string => dir !== undefined),
  ]
  const files = new Set<string>()
  const documents: string[][] = []
  for (const [index, directory] of directories.entries()) {
    const mdx: string[] | undefined =
      onProjectMdxFiles && index < roots.length ? [] : undefined
    const sources = mdx
      ? listSourceFiles(directory, undefined, mdx)
      : listSourceFiles(directory)
    for (const file of sources) {
      const filename = toId(file)
      if (
        !needles ||
        isProjectJsx(filename, importAliases) ||
        usesAny(file, needles)
      )
        files.add(filename)
    }
    if (mdx) documents.push(mdx.sort())
  }
  onProjectMdxFiles?.(documents.flat())
  return [...files].sort()
}

export interface FileNumbering {
  seedFileMap(files: string[]): void
}

/**
 * Number `files` in path order. Files numbered before keep their numbers, so
 * running it again as files appear (in development) numbers only the new ones,
 * after the existing ones.
 */
export function seedFileNumbers(
  engine: FileNumbering,
  files: Parameters<FileNumbering['seedFileMap']>[0],
): void {
  if (files.length > 0) engine.seedFileMap(files)
}

/** What a file mentions when the build extracts it: the package, StyleX, and the packages Devup UI takes the place of */
export function extractedNeedles(
  libPackage: string,
  importAliases: object,
): string[] {
  return [libPackage, '@stylexjs/stylex', ...Object.keys(importAliases)]
}
