import { createHash } from 'node:crypto'

import type { PrewarmedOutput } from './coordinator'

export interface WorkerOutput {
  hash: string
  code: string
  dependencies?: string[]
}

/** Match the loader input, including any transform that ran before us. */
export function sourceHash(source: string): string {
  return createHash('sha256').update(source, 'utf16le').digest('base64')
}

/** Turbopack resolves every numbered stylesheet through the placeholder. */
export function rewriteCssImports(
  code: string,
  fileNum?: number | null,
  version?: string,
): string {
  const pattern = /devup-ui-(\d+)\.css/g
  if (version === undefined)
    return code.replace(pattern, 'devup-ui.css?fileNum=$1')
  return code.replace(pattern, (_, num: string) =>
    Number(num) === fileNum
      ? `devup-ui.css?fileNum=${num}&v=${version}`
      : `devup-ui.css?fileNum=${num}`,
  )
}

// Bound the copy each Turbopack worker retains. Never include original
// sources, source maps, or modules the engine left unchanged.
export const MAX_SNAPSHOT_BYTES = 1024 * 1024

export function workerSnapshot(
  outputs: Map<string, PrewarmedOutput>,
  singleCss: boolean,
): string {
  const rows: string[] = []
  let bytes = 2
  for (const [name, output] of outputs) {
    if (output.map || output.source === output.code) continue
    if (output.code.length > MAX_SNAPSHOT_BYTES) return '[]'
    const row = JSON.stringify([
      name,
      {
        hash: sourceHash(output.source),
        code: singleCss ? output.code : rewriteCssImports(output.code),
        dependencies: output.dependencies,
      } satisfies WorkerOutput,
    ])
    bytes += Buffer.byteLength(row) + 1
    if (bytes > MAX_SNAPSHOT_BYTES) return '[]'
    rows.push(row)
  }
  return '[' + rows.join(',') + ']'
}
