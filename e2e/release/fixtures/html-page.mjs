/**
 * A Rollup / Rolldown plugin emitting `index.html`, which links every emitted
 * stylesheet and loads the entry chunk. Rollup has no HTML pipeline, so the
 * page only lists what the build emitted.
 */
export function htmlPage() {
  return {
    name: 'release-html-page',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle)
      const styles = files
        .filter(
          (file) => file.type === 'asset' && file.fileName.endsWith('.css'),
        )
        .map(({ fileName }) => `<link rel="stylesheet" href="/${fileName}">`)
        .join('')
      const scripts = files
        .filter((file) => file.type === 'chunk' && file.isEntry)
        .map(
          ({ fileName }) =>
            `<script type="module" src="/${fileName}"></script>`,
        )
        .join('')
      this.emitFile({
        type: 'asset',
        fileName: 'index.html',
        source: `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Release compatibility</title>${styles}</head><body><div id="root"></div>${scripts}</body></html>`,
      })
    },
  }
}
