import { globSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * The English paths with a `page.<locale>.mdx` / `page.<locale>.tsx` beside
 * their English page, found the way script.js finds the translated pages:
 * route groups and `[dynamic]` segments are not part of the URL.
 *
 * Read from the file system at build time rather than from the generated page
 * registry, whose page and layout imports would otherwise join the graph of
 * every English page.
 */
export function getTranslatedPaths(locale: string): string[] {
  return globSync(`**/page.${locale}.{mdx,tsx}`, {
    cwd: resolve(process.cwd(), 'src/app/(detail)'),
  })
    .map(
      (file) =>
        `/${file
          .split(/[/\\]/u)
          .slice(0, -1)
          .filter((segment) => !/^[([]/u.test(segment))
          .join('/')}`,
    )
    .sort()
}
