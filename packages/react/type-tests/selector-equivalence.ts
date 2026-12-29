import type {
  AdvancedSelector,
  AdvancedSelectorProps,
  CamelCase,
  ExtractSelector,
  MultipleSelectorProps,
  SimpleSelector,
  SimpleSelectorProps,
  StyleOrder,
} from '@devup-ui/react/types/props/selector'

type Assert<T extends true> = T
type SameUnion<A, B> = [A, B] extends [B, A] ? true : false

// Compare the complete set of accepted layers with the previous tuple range.
type PreviousRange<Acc extends number[] = []> = Acc['length'] extends 255
  ? Acc[number]
  : PreviousRange<[...Acc, Acc['length']]>
type _Layers = Assert<SameUnion<StyleOrder, Exclude<PreviousRange, 0>>>

// Keep the original per-key remapping as a reference for all CSS pseudos.
type PreviousCamelCase<S extends string> =
  S extends Lowercase<S>
    ? S extends `${infer F}-${infer RF}${infer R}`
      ? `${F}${Uppercase<RF>}${PreviousCamelCase<R>}`
      : S
    : PreviousCamelCase<Lowercase<S>>
type PreviousKeys<S> = keyof {
  [
    K in ExtractSelector<S> as
      `_${PreviousCamelCase<K>}` | `_group${Capitalize<PreviousCamelCase<K>>}`
  ]?: unknown
}
type _Simple = Assert<
  SameUnion<
    keyof SimpleSelectorProps,
    PreviousKeys<Exclude<SimpleSelector, AdvancedSelector>>
  >
>
type _Advanced = Assert<
  SameUnion<
    keyof AdvancedSelectorProps,
    PreviousKeys<Exclude<AdvancedSelector, SimpleSelector>>
  >
>
type _Multiple = Assert<
  SameUnion<
    keyof MultipleSelectorProps,
    PreviousKeys<Extract<AdvancedSelector, SimpleSelector>>
  >
>
type _ThemeNames = Assert<
  SameUnion<
    CamelCase<'Dark-BLUE' | 'high-contrast-light'>,
    'darkBlue' | 'highContrastLight'
  >
>
