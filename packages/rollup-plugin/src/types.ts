/**
 * The parts of the Rollup and Rolldown plugin APIs the plugin uses. They are
 * declared here instead of imported, so the plugin's types depend on neither
 * bundler: a Rollup project need not install Rolldown, nor the reverse, and
 * the plugin object is assignable to the `Plugin` type of both (checked by
 * `type-tests`).
 */

/** What every hook context offers */
export interface MinimalContext {
  warn(message: string): void
  readonly meta: { readonly watchMode: boolean }
}

/** The context of `buildStart` and `transform` */
export interface BuildContext extends MinimalContext {
  addWatchFile(id: string): void
}

/** The context of `generateBundle` */
export interface BundleContext extends MinimalContext {
  emitFile(file: {
    readonly type: 'asset'
    readonly name: string
    readonly source: string
  }): string
  getModuleInfo(
    id: string,
  ): { readonly importedIds: readonly string[] } | null | undefined
}

/** The normalized input options `buildStart` receives */
export interface InputOptionsLike {
  readonly input?:
    string | readonly string[] | Readonly<Record<string, string>> | undefined
  /** Rolldown's project directory; Rollup has none */
  readonly cwd?: string | undefined
}

/** A chunk as `renderChunk` receives it */
export interface RenderedChunkLike {
  /** The rendered code of each module in the chunk, by id */
  readonly modules: Readonly<Record<string, { readonly code: string | null }>>
}

/** An output file of `generateBundle` */
export type OutputFileLike =
  | {
      readonly type: 'chunk'
      readonly name: string
      readonly moduleIds: readonly string[]
    }
  | { readonly type: 'asset' }

export interface TransformResultLike {
  readonly code: string
  readonly map?: string | null
  readonly meta?: Readonly<Record<string, unknown>>
}

export interface ChangeEventLike {
  readonly event: 'create' | 'update' | 'delete'
}

/** A Rollup / Rolldown plugin, as `DevupUI` returns it */
export interface DevupUIRollupPlugin {
  readonly name: string
  buildStart?(this: BuildContext, options: InputOptionsLike): Promise<void>
  resolveId?: {
    readonly order: 'pre'
    handler(source: string, importer: string | undefined): string | null
  }
  load?(id: string): { code: string; moduleSideEffects: boolean } | null
  transform?: {
    readonly order: 'pre' | 'post'
    handler(
      this: BuildContext,
      code: string,
      id: string,
    ): Promise<TransformResultLike | null>
  }
  shouldTransformCachedModule?(options: {
    readonly id: string
    readonly meta: Readonly<Record<string, unknown>>
  }): boolean
  watchChange?(id: string, change: ChangeEventLike): Promise<void>
  renderChunk?(
    this: MinimalContext,
    code: string,
    chunk: RenderedChunkLike,
  ): {
    code: string
    map: { version: 3; sources: string[]; names: string[]; mappings: string }
  } | null
  generateBundle?(
    this: BundleContext,
    options: unknown,
    bundle: Readonly<Record<string, OutputFileLike>>,
  ): void
  buildEnd?(error?: Error): void
  closeBundle?(): void
  closeWatcher?(): void
}
