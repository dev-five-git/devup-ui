/** The part of a bundle's outputs read here. */
interface Output {
  viteMetadata?: { importedCss?: Set<string> }
}

/**
 * Take the sheets that ended up empty out of a bundle: the files themselves
 * and every chunk's record of importing them.
 *
 * A file imports its own sheet whenever it has styles, but where they land is
 * settled later: every style of a file several routes share is hoisted into
 * the base sheet, leaving its own sheet with nothing. Emitted, each is an
 * empty asset that pages link and fetch, and since empty files hash alike,
 * the bundler numbers their names in an order that differs per environment.
 *
 * Vite reads `importedCss` after this to write its manifests and preload
 * lists, so nothing refers to a file taken out here.
 */
export function dropEmptySheets(
  bundle: Record<string, Output>,
  empty: ReadonlySet<string>,
): void {
  if (empty.size === 0) return
  for (const file of empty) delete bundle[file]
  for (const output of Object.values(bundle)) {
    const imported = output.viteMetadata?.importedCss
    if (!imported) continue
    for (const file of empty) imported.delete(file)
  }
}
