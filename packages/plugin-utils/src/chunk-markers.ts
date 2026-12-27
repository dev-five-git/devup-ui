import { readFileSync } from 'node:fs'

import {
  applyMarkerEdits,
  ComponentMarkerLedger,
  markerEditMap,
  markerEdits,
  markerLikeTokens,
  markerWarning,
  unscannedCause,
} from './component-markers'

interface MarkerOutput {
  readonly givenMarkers?: readonly string[]
  readonly selectedMarkers?: readonly string[]
}

interface RenderedChunk {
  /** The rendered code of each module in the chunk, by id */
  readonly modules: Readonly<Record<string, { readonly code: string | null }>>
}

function readSource(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf-8')
  } catch {
    return undefined
  }
}

/**
 * Component-selector markers in a build of a Rollup-compatible bundler (Vite,
 * Rollup, Rolldown, tsdown): what the scan and the transforms report, and the
 * chunks rewritten without the markers no module selects once every module is
 * transformed
 */
export function createChunkMarkers() {
  const ledger = new ComponentMarkerLedger()
  let warned = false
  let plan: ReturnType<ComponentMarkerLedger['plan']> | undefined
  return {
    /** A new build begins */
    reset() {
      ledger.clear()
      plan = undefined
      warned = false
    },
    /**
     * An environment's build begins: its chunks follow the plan made once its
     * own modules are transformed
     */
    scanned(selections: readonly string[] | undefined, ids: readonly string[]) {
      ledger.scanned(selections, ids)
      plan = undefined
      warned = false
    },
    /** What the transform of module `file` read and gave */
    record(file: string, input: string, output: MarkerOutput) {
      const id = file.replaceAll('\\', '/')
      const selectedMarkers = output.selectedMarkers ?? []
      ledger.record({
        id,
        input,
        givenMarkers: output.givenMarkers ?? [],
        selectedMarkers,
        cause: selectedMarkers.length
          ? unscannedCause(id, input, readSource(file))
          : undefined,
      })
    },
    /**
     * `code` without the markers no module selects, with its map; `null` when
     * nothing changes. `context` hears once why a build keeps them.
     */
    renderChunk(
      code: string,
      chunk: RenderedChunk,
      context: { warn(message: string): void },
    ) {
      plan ??= ledger.plan()
      if ('keep' in plan) {
        const warning = markerWarning(plan.keep)
        if (warning && !warned) context.warn(warning)
        warned = true
        return null
      }
      // Bundlers may materialize the rendered modules lazily.
      const candidates = markerEdits(code, plan.strip)
      if (!candidates.length) return null
      let strip: Set<string> | undefined
      for (const [id, module] of Object.entries(chunk.modules)) {
        if (ledger.recorded(id.replaceAll('\\', '/'))) continue
        const source = module.code
        if (!source) continue
        for (const token of markerLikeTokens(source)) {
          if (!plan.strip.has(token)) continue
          strip ??= new Set(plan.strip)
          strip.delete(token)
          if (!strip.size) return null
        }
      }
      const edits = strip ? markerEdits(code, strip) : candidates
      if (!edits.length) return null
      return {
        code: applyMarkerEdits(code, edits),
        map: markerEditMap(code, edits),
      }
    },
  }
}
