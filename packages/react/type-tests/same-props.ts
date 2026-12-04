// Checks a props type rewritten to type-check faster describes the same props
// as the type it was written as: the same keys, each optional in both or in
// neither, and each typed identically, or for the keys in `Loose`, taking the
// same values.
import type {
  DevupComponentProps,
  DevupIntrinsicProps,
} from '../src/types/props'
import type { DevupCustomShorthands } from '../src/types/shorthand'

type Identical<X, Y> =
  (<V>() => V extends X ? 1 : 2) extends <V>() => V extends Y ? 1 : 2
    ? true
    : false

type Equivalent<X, Y> = [X] extends [Y]
  ? [Y] extends [X]
    ? true
    : false
  : false

type OptionalKeys<T> = {
  [K in keyof T]-?: object extends Pick<T, K> ? K : never
}[keyof T]

/** The keys `A` and `B` both have and type differently */
type DifferentlyTypedKeys<A, B, Loose extends PropertyKey> = {
  [K in Extract<keyof A, keyof B>]-?: (
    K extends Loose ? Equivalent<A[K], B[K]> : Identical<A[K], B[K]>
  ) extends true
    ? never
    : K
}[Extract<keyof A, keyof B>]

/** `true` when `A` and `B` describe the same props; otherwise what differs */
export type SameProps<A, B, Loose extends PropertyKey = never> =
  Identical<keyof A, keyof B> extends false
    ? { keys: [Exclude<keyof A, keyof B>, Exclude<keyof B, keyof A>] }
    : Identical<OptionalKeys<A>, OptionalKeys<B>> extends false
      ? { optional: [OptionalKeys<A>, OptionalKeys<B>] }
      : [DifferentlyTypedKeys<A, B, Loose>] extends [never]
        ? true
        : { types: DifferentlyTypedKeys<A, B, Loose> }

/** `DevupDefaultComponentMergedProps<T>` as it was written before its `children` took JSX children as a subtype */
export type WrittenDefaultComponentMergedProps<
  T extends keyof React.JSX.IntrinsicElements,
> = Omit<
  DevupIntrinsicProps<T>,
  | 'color'
  | 'content'
  | 'height'
  | 'translate'
  | 'width'
  | keyof DevupCustomShorthands
> & {
  props?: Omit<DevupIntrinsicProps<T>, 'children'>
} & DevupComponentProps<T>
