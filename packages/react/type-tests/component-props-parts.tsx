// `DevupComponentProps<T>` extends `DevupProps` and `DevupThemeSelectorProps`
// directly instead of `DevupPropsWithTheme`, and the default props interfaces
// extend the parts of `DevupComponentProps<T>` instead of it, so each checker
// builds fewer member tables. This file checks the props stay exactly the same
// as those written the previous way (copied below, kept only here): for every
// component and default element, the polymorphic props, `Parameters`, the
// keys offered as completions, the type of every prop, and what is rejected.
// It is checked on the web and with `@devup-ui/react/native/types`, where the
// props of a React Native component share keys with the style props.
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
  DevupComponentBaseProps,
  DevupComponentProps,
  DevupDefaultButtonProps,
  DevupDefaultDivProps,
  DevupDefaultImgProps,
  DevupDefaultInputProps,
  DevupDefaultSpanProps,
  DevupIntrinsicProps,
  DevupPolymorphicComponentMergedProps,
  DevupPropsWithTheme,
} from '@devup-ui/react/types/props'
import type { DevupCustomShorthands } from '@devup-ui/react/types/shorthand'

import type {
  IdenticalProps,
  MutuallyAssignable,
  SameProps,
} from './same-props'

type Assert<T extends true> = T
type Identical<X, Y> =
  (<V>() => V extends X ? 1 : 2) extends <V>() => V extends Y ? 1 : 2
    ? true
    : false

/** `DevupComponentProps<T>` as it was written before */
interface PreviousComponentProps<
  T extends React.ElementType,
> extends DevupPropsWithTheme {
  as?: T
  styleVars?: Record<string, string | number | undefined>
}

type PreviousJsxChildren<C> =
  C | React.JSX.Element | readonly PreviousJsxChildren<C>[]

/** The default props of a component rendering `T`, as they were written before */
type PreviousDefaultProps<T extends keyof React.JSX.IntrinsicElements> = Omit<
  DevupIntrinsicProps<T>,
  | 'color'
  | 'content'
  | 'height'
  | 'translate'
  | 'width'
  | keyof DevupCustomShorthands
  | 'children'
> & {
  [K in keyof DevupIntrinsicProps<T> as K extends 'children' ? K : never]: [
    PreviousJsxChildren<DevupIntrinsicProps<T>[K]>,
  ] extends [DevupIntrinsicProps<T>[K]]
    ? PreviousJsxChildren<DevupIntrinsicProps<T>[K]>
    : DevupIntrinsicProps<T>[K]
} & {
  props?: Omit<DevupIntrinsicProps<T>, 'children'>
} & PreviousComponentProps<T>

/** The polymorphic props, as they were written before */
type PreviousMerge<T, U> = Omit<T, Extract<keyof T, keyof U>> & U
type PreviousPolymorphicProps<T extends React.ElementType> = PreviousMerge<
  DevupComponentBaseProps<T>,
  PreviousComponentProps<T>
> & { as: T }

/** `true` when `A` and `B` describe the same props by every check, and offer the same keys */
type Same<A, B> =
  SameProps<A, B> extends true
    ? IdenticalProps<A, B> extends true
      ? MutuallyAssignable<A, B> extends true
        ? Identical<keyof A, keyof B>
        : false
      : false
    : false

// The style props of a component, whatever it renders
type _ComponentDiv = Assert<
  Same<DevupComponentProps<'div'>, PreviousComponentProps<'div'>>
>
type _ComponentSection = Assert<
  Same<DevupComponentProps<'section'>, PreviousComponentProps<'section'>>
>
type _ComponentAnchor = Assert<
  Same<DevupComponentProps<'a'>, PreviousComponentProps<'a'>>
>
type _ComponentElementType = Assert<
  Same<
    DevupComponentProps<React.ElementType>,
    PreviousComponentProps<React.ElementType>
  >
>

// What a component rendering its default element takes
type _Div = Assert<Same<DevupDefaultDivProps, PreviousDefaultProps<'div'>>>
type _Span = Assert<Same<DevupDefaultSpanProps, PreviousDefaultProps<'span'>>>
type _Img = Assert<Same<DevupDefaultImgProps, PreviousDefaultProps<'img'>>>
type _Input = Assert<
  Same<DevupDefaultInputProps, PreviousDefaultProps<'input'>>
>
type _Button = Assert<
  Same<DevupDefaultButtonProps, PreviousDefaultProps<'button'>>
>

// What each component's declaration says it takes by default
type _Box = Assert<Same<Parameters<typeof Box>[0], PreviousDefaultProps<'div'>>>
type _Flex = Assert<
  Same<Parameters<typeof Flex>[0], PreviousDefaultProps<'div'>>
>
type _Grid = Assert<
  Same<Parameters<typeof Grid>[0], PreviousDefaultProps<'div'>>
>
type _VStack = Assert<
  Same<Parameters<typeof VStack>[0], PreviousDefaultProps<'div'>>
>
type _Center = Assert<
  Same<Parameters<typeof Center>[0], PreviousDefaultProps<'div'>>
>
type _Text = Assert<
  Same<Parameters<typeof Text>[0], PreviousDefaultProps<'span'>>
>
type _Image = Assert<
  Same<Parameters<typeof Image>[0], PreviousDefaultProps<'img'>>
>
type _Input2 = Assert<
  Same<Parameters<typeof Input>[0], PreviousDefaultProps<'input'>>
>
type _Button2 = Assert<
  Same<Parameters<typeof Button>[0], PreviousDefaultProps<'button'>>
>

// What a component takes with `as`: an element, or a component with required props
function Card(props: { title: string; tone?: 'light' | 'dark' }) {
  return <section>{props.title}</section>
}
type _AsSection = Assert<
  Same<
    DevupPolymorphicComponentMergedProps<'section'>,
    PreviousPolymorphicProps<'section'>
  >
>
type _AsAnchor = Assert<
  Same<DevupPolymorphicComponentMergedProps<'a'>, PreviousPolymorphicProps<'a'>>
>
type _AsButton = Assert<
  Same<
    DevupPolymorphicComponentMergedProps<'button'>,
    PreviousPolymorphicProps<'button'>
  >
>
type _AsCard = Assert<
  Same<
    DevupPolymorphicComponentMergedProps<typeof Card>,
    PreviousPolymorphicProps<typeof Card>
  >
>

// The type of selector, responsive and theme props, prop by prop
type _Hover = Assert<
  Identical<
    DevupDefaultDivProps['_hover'],
    PreviousDefaultProps<'div'>['_hover']
  >
>
type _GroupFocus = Assert<
  Identical<
    DevupDefaultSpanProps['_groupFocus'],
    PreviousDefaultProps<'span'>['_groupFocus']
  >
>
type _Bg = Assert<
  Identical<DevupDefaultDivProps['bg'], PreviousDefaultProps<'div'>['bg']>
>
type _ThemeDark = Assert<
  Identical<
    DevupDefaultDivProps['_themeDark'],
    PreviousDefaultProps<'div'>['_themeDark']
  >
>
type _MediaQuery = Assert<
  Identical<
    DevupDefaultDivProps['@media (min-width: 1px)'],
    PreviousDefaultProps<'div'>['@media (min-width: 1px)']
  >
>
type _As = Assert<
  Identical<DevupDefaultDivProps['as'], PreviousDefaultProps<'div'>['as']>
>
type _StyleVars = Assert<
  Identical<
    DevupDefaultInputProps['styleVars'],
    PreviousDefaultProps<'input'>['styleVars']
  >
>

// Accepted the same way: responsive arrays, theme tokens, selectors, `as`
export const accepted = (
  <>
    <Box
      _hover={{ bg: '$primary', p: [1, null, 2] }}
      _themeDark={{ color: 'white' }}
      bg="$text"
      p={[1, 2, '3px']}
      selectors={{ '&:hover': { color: 'red' } }}
      styleVars={{ size: 1 }}
    />
    <Flex flexDir={['column', 'row']} gap={2} />
    <Text _groupFocus={{ color: 'red' }} typography={undefined}>
      text
    </Text>
    <Image objectPos="center" src="/a.png" />
    <Input _focus={{ outline: 'none' }} placeholder="name" />
    <Button _active={{ opacity: 0.5 }} />
    <Center w="100%" />
    <VStack gap={[1, 2]} />
    <Grid gridTemplateColumns="1fr 1fr" />
    <Box as="a" href="/docs" onClick={(event) => event.currentTarget.href} />
    <Box as={Card} props={{ title: 'card', tone: 'dark' }} />
  </>
)

// Rejected the same way
export const rejected = (
  <>
    {/* @ts-expect-error a prop no component takes */}
    <Box notAProp />
    {/* @ts-expect-error a value a CSS prop does not take */}
    <Box display={1n} />
    {/* @ts-expect-error a value a selector does not take */}
    <Box _hover={{ display: {} }} />
    {/* @ts-expect-error a value inside a responsive array a CSS prop does not take */}
    <Flex flexDir={['column', {}]} />
    {/* @ts-expect-error styleVars takes strings and numbers */}
    <Text styleVars={{ size: {} }} />
    {/* @ts-expect-error a theme selector takes style props */}
    <Box _themeDark={{ display: {} }} />
    {/* @ts-expect-error an element that does not exist */}
    <Box as="not-an-element" />
    {/* @ts-expect-error the props of the element given as `as` */}
    <Box as="a" href={1} />
    {/* @ts-expect-error the required props of the component given as `as` */}
    <Box as={Card} />
    {/* @ts-expect-error an attribute of another element */}
    <Image href="/a" />
  </>
)

// The checks tell the old and new apart when they differ
interface OtherComponentProps<
  T extends React.ElementType,
> extends DevupPropsWithTheme {
  as?: T
  styleVars?: Record<string, string>
}
type _Differs = Assert<
  // @ts-expect-error a prop typed differently
  Same<DevupComponentProps<'div'>, OtherComponentProps<'div'>>
>
