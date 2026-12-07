// Each component takes the props of the element it renders by default as an
// interface, which the checker reads once instead of combining the members of
// an intersection for each use. The interface describes the same props as the
// intersection did: on the web, and (as this file is also checked with
// `@devup-ui/react/native/types`) where the props of a React Native component
// share keys with the style props
import {
  Box,
  Button,
  Center,
  Flex,
  Grid,
  Image,
  Input,
  Text,
  VStack,
} from '@devup-ui/react'
import type {
  DevupComponentPropLiteralKeys,
  DevupComponentProps,
  DevupDefaultButtonProps,
  DevupDefaultComponentMergedProps,
  DevupDefaultDivProps,
  DevupDefaultImgProps,
  DevupDefaultInputProps,
  DevupDefaultSharedKeys,
  DevupDefaultSpanProps,
} from '@devup-ui/react/types/props'

import type {
  IdenticalProps,
  IntersectedDefaultComponentMergedProps,
  MutuallyAssignable,
  OverlappingDefaultKeys,
  SameProps,
} from './same-props'

type Assert<T extends true> = T
type Tag = 'div' | 'span' | 'img' | 'input' | 'button'

/** `true` when `P` describes the same props as the intersection for `T`, by every check */
type SameAsIntersection<P, T extends Tag> =
  SameProps<P, IntersectedDefaultComponentMergedProps<T>> extends true
    ? IdenticalProps<P, IntersectedDefaultComponentMergedProps<T>> extends true
      ? MutuallyAssignable<P, IntersectedDefaultComponentMergedProps<T>>
      : false
    : false

type _DivProps = Assert<SameAsIntersection<DevupDefaultDivProps, 'div'>>
type _SpanProps = Assert<SameAsIntersection<DevupDefaultSpanProps, 'span'>>
type _ImgProps = Assert<SameAsIntersection<DevupDefaultImgProps, 'img'>>
type _InputProps = Assert<SameAsIntersection<DevupDefaultInputProps, 'input'>>
type _ButtonProps = Assert<
  SameAsIntersection<DevupDefaultButtonProps, 'button'>
>

// The alias still is the intersection
type _DivAlias = Assert<
  SameAsIntersection<DevupDefaultComponentMergedProps<'div'>, 'div'>
>
type _SpanAlias = Assert<
  SameAsIntersection<DevupDefaultComponentMergedProps<'span'>, 'span'>
>

// What each component's declaration says it takes by default
type _BoxParameters = Assert<
  SameAsIntersection<Parameters<typeof Box>[0], 'div'>
>
type _FlexParameters = Assert<
  SameAsIntersection<Parameters<typeof Flex>[0], 'div'>
>
type _GridParameters = Assert<
  SameAsIntersection<Parameters<typeof Grid>[0], 'div'>
>
type _VStackParameters = Assert<
  SameAsIntersection<Parameters<typeof VStack>[0], 'div'>
>
type _CenterParameters = Assert<
  SameAsIntersection<Parameters<typeof Center>[0], 'div'>
>
type _TextParameters = Assert<
  SameAsIntersection<Parameters<typeof Text>[0], 'span'>
>
type _ImageParameters = Assert<
  SameAsIntersection<Parameters<typeof Image>[0], 'img'>
>
type _InputParameters = Assert<
  SameAsIntersection<Parameters<typeof Input>[0], 'input'>
>
type _ButtonParameters = Assert<
  SameAsIntersection<Parameters<typeof Button>[0], 'button'>
>

/** `true` when the shared keys include every key two parts have, found by comparing every key */
type CoversOverlaps<T extends Tag> = [
  Exclude<OverlappingDefaultKeys<T>, DevupDefaultSharedKeys<T>>,
] extends [never]
  ? true
  : false

type _DivOverlaps = Assert<CoversOverlaps<'div'>>
type _SpanOverlaps = Assert<CoversOverlaps<'span'>>
type _ImgOverlaps = Assert<CoversOverlaps<'img'>>
type _InputOverlaps = Assert<CoversOverlaps<'input'>>
type _ButtonOverlaps = Assert<CoversOverlaps<'button'>>

// The shared keys rely on every style prop that is not a selector or an
// at-rule being among the literal keys
type _LiteralKeysCoverStyleProps = Assert<
  [
    Exclude<
      keyof DevupComponentProps<'div'>,
      DevupComponentPropLiteralKeys | `_${string}` | `@${string}`
    >,
  ] extends [never]
    ? true
    : false
>

// The check tells props apart
// @ts-expect-error other props
type _PropsDiffer = Assert<SameAsIntersection<DevupDefaultSpanProps, 'div'>>
type WithId = DevupDefaultDivProps & { id: string }
// @ts-expect-error a prop optional in only one
type _OptionalityDiffers = Assert<SameAsIntersection<WithId, 'div'>>
type WithRedBg = DevupDefaultDivProps & { bg?: 'red' }
// @ts-expect-error a prop typed differently
type _TypesDiffer = Assert<SameAsIntersection<WithRedBg, 'div'>>
// @ts-expect-error a prop readonly in only one
type _ReadonlyDiffers = Assert<IdenticalProps<{ a?: 1 }, { readonly a?: 1 }>>
type WithIndex = { a?: 1; [k: `@${string}`]: 1 }
// @ts-expect-error an index signature in only one
type _IndexDiffers = Assert<IdenticalProps<{ a?: 1 }, WithIndex>>
