import { existsSync } from 'node:fs'
import { extname } from 'node:path'

export function toLoaderError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

/**
 * The file on disk a module came from. A Turbopack rule with `as` hands later
 * rules the module under a renamed path: `@next/mdx` compiles `page.mdx` with
 * `as: '*.tsx'`, so the source rule receives the compiled JavaScript as
 * `page.mdx.tsx`, which does not exist. Extracting under that name would make
 * the coordinator drop its styles as a deleted source, so the original file
 * names the module instead; the extractor reads `.mdx` as compiled MDX.
 */
export function sourceFilePath(resourcePath: string): string {
  if (!/\.mdx\.[^./\\]+$/i.test(resourcePath) || existsSync(resourcePath))
    return resourcePath
  const original = resourcePath.slice(
    0,
    resourcePath.length - extname(resourcePath).length,
  )
  return existsSync(original) ? original : resourcePath
}

export function parseSourceMap(sourceMap: string | undefined): string | null {
  if (!sourceMap) return null

  JSON.parse(sourceMap)
  return sourceMap
}
