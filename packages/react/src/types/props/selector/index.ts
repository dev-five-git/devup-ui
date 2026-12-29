import type { AdvancedPseudos, SimplePseudos } from 'csstype-extra'

import type { ResponsiveValue } from '../../responsive-value'
import type { DevupTheme } from '../../theme'
import type { DevupProps } from '../index'

type Range<
  N extends number,
  Acc extends number[] = [],
> = Acc['length'] extends N ? Acc[number] : Range<N, [...Acc, Acc['length']]>

// Building a tuple all the way to 255 also builds every shorter tuple.
// Combine digits instead, so the longest tuple has ten elements.
type Digit = Range<10>
type NonZeroDigit = Exclude<Digit, 0>
type Decimal<S extends string> = S extends `${infer N extends number}`
  ? N
  : never

/** The cascade layer orders the build places a style in: 1 to 254, written as a number or as its digits. Any other value is ignored by the build. */
export type StyleOrder =
  | NonZeroDigit
  | Decimal<
      | `${NonZeroDigit}${Digit}`
      | `1${Digit}${Digit}`
      | `2${Range<5>}${Digit}`
      | `25${Range<5>}`
    >

type LowercaseToCamelCase<S extends string> =
  S extends `${infer F}-${infer RF}${infer R}`
    ? `${F}${Uppercase<RF>}${LowercaseToCamelCase<R>}`
    : S

export type CamelCase<S extends string> = LowercaseToCamelCase<Lowercase<S>>

type PascalCase<S extends string> = Capitalize<CamelCase<S>>

export type SelectorProps<T> = ResponsiveValue<T | string | false>
export type DevupThemeSelectorProps = keyof DevupTheme extends undefined
  ? Partial<Record<`_theme${string}`, SelectorProps<DevupProps>>>
  : Partial<
      Record<`_theme${PascalCase<keyof DevupTheme>}`, SelectorProps<DevupProps>>
    >

export type NormalizedSelector<T> = Exclude<T, `:-${string}` | `::-${string}`>
export type SimpleSelector = NormalizedSelector<SimplePseudos>

export type AdvancedSelector = NormalizedSelector<AdvancedPseudos>

export type ExtractSelector<T> = T extends `::${infer R}`
  ? R
  : T extends `:${infer R}`
    ? R
    : never

// Each selector in a group has the same value type. Compute the union of
// names once instead of remapping its members for every property lookup.
type SelectorKey<S extends string> =
  `_${CamelCase<S>}` | `_group${PascalCase<S>}`

export type AdvancedSelectorProps = {
  [
    K in SelectorKey<ExtractSelector<Exclude<AdvancedSelector, SimpleSelector>>>
  ]?: SimpleSelectorProps &
    AdvancedSelectorProps & {
      params: string[]
      selectors?: Selectors
    }
}

export type MultipleSelectorProps = {
  [
    K in SelectorKey<ExtractSelector<Extract<AdvancedSelector, SimpleSelector>>>
  ]?: SelectorProps<DevupProps> & {
    params?: string[]
  }
}

export type SimpleSelectorProps = {
  [
    K in SelectorKey<ExtractSelector<Exclude<SimpleSelector, AdvancedSelector>>>
  ]?: SelectorProps<DevupProps>
}

export type Selectors = Partial<
  Record<
    | (string & {})
    | `&${SimpleSelector}`
    | `_${CamelCase<ExtractSelector<SimpleSelector>>}`,
    SelectorProps<DevupProps>
  >
>

export type AtRuleRecord = Partial<
  Record<string & {}, SelectorProps<DevupProps>>
>

/** Props that wrap styles in a fixed `@media` query, e.g. `_motionReduce`. */
export type MediaShorthand =
  | '_print'
  | '_screen'
  | '_all'
  | '_portrait'
  | '_landscape'
  | '_motionReduce'
  | '_motionSafe'
  | '_contrastMore'
  | '_contrastLess'
  | '_forcedColors'

export type MediaShorthandProps = {
  [K in MediaShorthand]?: SelectorProps<DevupProps>
}

/** At-rule keys carrying their condition, e.g. `'@media print'`. */
export type AtRuleKey =
  `@media ${string}` | `@supports ${string}` | `@container ${string}`

export interface DevupSelectorProps
  extends SimpleSelectorProps, AdvancedSelectorProps, MediaShorthandProps {
  [key: AtRuleKey]: SelectorProps<DevupProps> | undefined

  // at-rules (underscore prefix)
  _container?: AtRuleRecord
  _media?: AtRuleRecord
  _supports?: AtRuleRecord

  // at-rules (@ prefix)
  '@container'?: AtRuleRecord
  '@media'?: AtRuleRecord
  '@supports'?: AtRuleRecord

  selectors?: Selectors

  styleOrder?: StyleOrder | `${StyleOrder}`
}
