/** What a build transform's output depends on besides the module id. */
export interface BuildTransformKey {
  /** The code the transform was given. */
  readonly code: string
  /** The config generation it was extracted under. */
  readonly config: number
  /** The class-slot reservation revision it was extracted under. */
  readonly reservation: number
}

/** A finished build transform: its output and the files it read. */
export interface BuildTransform<Result> {
  readonly result: Result
  readonly dependencies: readonly string[]
}

interface StoredTransform<Result> {
  readonly key: BuildTransformKey
  readonly transform: BuildTransform<Result>
}

function sameKey(a: BuildTransformKey, b: BuildTransformKey): boolean {
  return (
    a.code === b.code &&
    a.config === b.config &&
    a.reservation === b.reservation
  )
}

/**
 * The transforms of one build, by module id. Vite builds each environment
 * (client, ssr, a framework's rsc) on its own and transforms a module in every
 * one that imports it; the extraction is the same each time, so a module
 * given the same code under the same config and reservation reuses the first
 * output instead of extracting again.
 */
export function createBuildTransforms<Result>() {
  const transforms = new Map<string, StoredTransform<Result>>()
  return {
    /** The finished transform of `id` under `key`, if there is one. */
    get(
      id: string,
      key: BuildTransformKey,
    ): BuildTransform<Result> | undefined {
      const stored = transforms.get(id)
      return stored && sameKey(stored.key, key) ? stored.transform : undefined
    },
    /** Remember the transform of `id` under `key`. */
    set(
      id: string,
      key: BuildTransformKey,
      transform: BuildTransform<Result>,
    ): void {
      transforms.set(id, {
        key: { ...key },
        transform: {
          result: transform.result,
          dependencies: [...transform.dependencies],
        },
      })
    },
    /** Forget every transform, as a new build starts. */
    clear(): void {
      transforms.clear()
    },
  }
}
