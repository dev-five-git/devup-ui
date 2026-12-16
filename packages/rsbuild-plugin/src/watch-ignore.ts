import type { Rspack } from '@rsbuild/core'

type Ignored = NonNullable<Rspack.WatchOptions['ignored']>

/** What Rspack's watcher ignores when `watchOptions.ignored` is not set */
const DEFAULT_IGNORED = /[\\/](?:\.git|node_modules)[\\/]/

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The stylesheets the dev server writes into `cssDir`, under either path
 * separator: the per-file ones (`devup-ui-<n>.css`), and with `base` the
 * shared one (`devup-ui.css`) too
 */
export function ownSheets(cssDir: string, base: boolean): RegExp {
  const directory = cssDir
    .split(/[\\/]+/)
    .map(escape)
    .join('[\\\\/]')
  return new RegExp(
    `^${directory}[\\\\/]devup-ui${base ? '(?:-\\d+)?' : '-\\d+'}\\.css$`,
  )
}

/**
 * `ignored` of a watch with the paths `pattern` matches ignored as well.
 * Globs are kept as they are: the result has the type `ignored` had, which
 * every Rspack watcher reads.
 */
export function ignoreToo(
  ignored: Ignored | undefined,
  pattern: RegExp,
): Ignored {
  const current = ignored ?? DEFAULT_IGNORED
  if (current instanceof RegExp)
    // A global or sticky flag would make the test of one path depend on the last
    return new RegExp(
      `(?:${current.source})|(?:${pattern.source})`,
      current.flags.replace(/[gy]/g, ''),
    )
  if (typeof current === 'function')
    return (path: string) => current(path) || pattern.test(path)
  return current
}
