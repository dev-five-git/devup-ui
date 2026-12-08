import type { DevupCustomShorthands } from '../shorthand'
import type { Merge } from '../utils'
import type { DevupUiBackgroundProps } from './background'
import type { DevupUiBorderProps } from './border'
import type { DevupUiBoxModelProps } from './box-model'
import type { DevupUiBoxSizingProps } from './box-sizing'
import type { DevupCssProperties } from './css-properties'
import type { DevupUiFlexProps } from './flex'
import type { DevupUiImageProps } from './image'
import type { DevupUiMaskProps } from './mask'
import type { DevupUiMotionPathProps } from './motion-path'
import type { DevupUiPositionProps } from './position'
import type { DevupSelectorProps, DevupThemeSelectorProps } from './selector'
import type { DevupUiTextProps } from './text'

export interface DevupShortcutsProps
  extends
    DevupUiBackgroundProps,
    DevupUiBorderProps,
    DevupUiBoxModelProps,
    DevupUiBoxSizingProps,
    DevupUiFlexProps,
    DevupUiImageProps,
    DevupUiMotionPathProps,
    DevupUiPositionProps,
    DevupUiMaskProps,
    DevupUiTextProps,
    DevupCustomShorthands {}

export type DevupCommonProps = Merge<DevupCssProperties, DevupShortcutsProps>

export interface DevupProps extends DevupCommonProps, DevupSelectorProps {}

export interface DevupPropsWithTheme
  extends DevupProps, DevupThemeSelectorProps {}

export type StyledThemeValue = string | number

export interface StyledTheme {
  [key: string]: StyledThemeValue | StyledTheme
}

/*
 * `DevupComponentProps<T>` extends `DevupProps` and `DevupThemeSelectorProps`
 * directly rather than `DevupPropsWithTheme`, which has the same members: the
 * checker copies the members of every interface a type extends into a table
 * of its own, so one interface less between the CSS props and a component
 * saves each checker a table of about 1,400 members.
 */
export interface DevupComponentProps<T extends React.ElementType>
  extends DevupProps, DevupThemeSelectorProps {
  as?: T
  styleVars?: Record<string, string | number | undefined>
}

export type DevupComponentMergedProps<T extends React.ElementType> = Merge<
  DevupComponentBaseProps<T>,
  DevupComponentProps<T>
>

export type DevupPolymorphicComponentMergedProps<T extends React.ElementType> =
  DevupComponentMergedProps<T> & { as: T }

type DevupDefaultIntrinsicPropConflicts =
  | 'color'
  | 'content'
  | 'height'
  | 'translate'
  | 'width'
  | keyof DevupCustomShorthands

/**
 * The props a component takes, by the HTML element it renders on the web, in
 * place of that element's: empty on the web, and filled by
 * `@devup-ui/react/native/types` with the props of the React Native component
 * each renders on React Native (`div` a `View`, `span` a `Text`, ...).
 */
// biome-ignore lint/suspicious/noEmptyInterface: public module augmentation point for React Native.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DevupElementProps {}

/** The props of the element `T` a component renders */
export type DevupIntrinsicProps<T extends keyof React.JSX.IntrinsicElements> =
  T extends keyof DevupElementProps
    ? DevupElementProps[T]
    : React.ComponentProps<T>

/**
 * What `children` of type `C` takes, written so JSX children match it as a
 * subtype: JSX elements, arrays of children, or `C`. A JSX element is a
 * `ReactElement<any, any>`, and `any` is assignable to `ReactNode` but not its
 * subtype, so against `ReactNode` alone the subtype pass of overload
 * resolution rejects the first overload of every component with element
 * children, and the checker goes on to infer and check the polymorphic one
 * before it assigns to the first. It is used only where `C` accepts every
 * value of the union, so the props take the same values as with `C`.
 */
type DevupJsxChildren<C> =
  C | React.JSX.Element | readonly DevupJsxChildren<C>[]

/** The `children` of the props `P`, typed with `DevupJsxChildren` where that takes the same values */
type DevupDefaultChildrenProps<P> = {
  [K in keyof P as K extends 'children' ? K : never]: [
    DevupJsxChildren<P[K]>,
  ] extends [P[K]]
    ? DevupJsxChildren<P[K]>
    : P[K]
}

/** The props of the element `T` a component keeps: all but those it takes in their place and `children` */
type DevupDefaultElementProps<T extends keyof React.JSX.IntrinsicElements> =
  Omit<DevupIntrinsicProps<T>, DevupDefaultIntrinsicPropConflicts | 'children'>

/** The `props` prop, which passes the props of the element `T` through */
type DevupDefaultPropsProp<T extends keyof React.JSX.IntrinsicElements> = {
  props?: FilterChildren<DevupIntrinsicProps<T>>
}

/** The props a component rendering its default element `T` takes */
export type DevupDefaultComponentMergedProps<
  T extends keyof React.JSX.IntrinsicElements,
> = DevupDefaultElementProps<T> &
  DevupDefaultChildrenProps<DevupIntrinsicProps<T>> &
  DevupDefaultPropsProp<T> &
  DevupComponentProps<T>

/**
 * Every key of `DevupComponentProps` that is not a selector or an at-rule, as
 * a union of literals: the checker finds a key in such a union by a lookup,
 * where a union with patterns in it makes it compare the key with every
 * member. The keys of the selectors and at-rules, patterns among them, all
 * start with `_` or `@`.
 */
export type DevupComponentPropLiteralKeys =
  keyof DevupCommonProps | 'selectors' | 'styleOrder' | 'as' | 'styleVars'

/**
 * The keys more than one part of `DevupDefaultComponentMergedProps<T>` has, or
 * more: the keys of the element that a component also takes, and `children`
 * or `props` if a component took them as a style prop. Empty on the web.
 */
export type DevupDefaultSharedKeys<
  T extends keyof React.JSX.IntrinsicElements,
> =
  | Extract<
      keyof DevupDefaultElementProps<T>,
      DevupComponentPropLiteralKeys | 'props'
    >
  | Extract<keyof DevupDefaultElementProps<T>, `_${string}` | `@${string}`>
  | Extract<'children' | 'props', DevupComponentPropLiteralKeys>

/** `P` without the keys `K`, or `P` itself when there are none */
type DevupDefaultPart<P, K extends PropertyKey> = [K] extends [never]
  ? P
  : Omit<P, K>

/** The props of the element `T` a component keeps, but the shared keys */
type DevupDefaultOwnElementProps<T extends keyof React.JSX.IntrinsicElements> =
  DevupDefaultPart<DevupDefaultElementProps<T>, DevupDefaultSharedKeys<T>>

/** The `children` of the element `T`, unless shared */
type DevupDefaultOwnChildrenProps<T extends keyof React.JSX.IntrinsicElements> =
  DevupDefaultPart<
    DevupDefaultChildrenProps<DevupIntrinsicProps<T>>,
    DevupDefaultSharedKeys<T>
  >

/** The `props` prop, unless shared */
type DevupDefaultOwnPropsProp<T extends keyof React.JSX.IntrinsicElements> =
  DevupDefaultPart<DevupDefaultPropsProp<T>, DevupDefaultSharedKeys<T>>

/**
 * `as` and `styleVars`, the props `DevupComponentProps<T>` declares itself.
 * The interfaces below take the style props as the parts of
 * `DevupComponentProps<T>` (`DevupCommonProps`, `DevupSelectorProps`,
 * `DevupThemeSelectorProps` and these), each without the shared keys, instead
 * of `DevupComponentProps<T>` itself: the same props, but the checker does not
 * build the members of `DevupComponentProps<T>` and `DevupProps` into tables
 * of their own before it builds those of the interface.
 */
type DevupComponentOwnProps<T extends React.ElementType> = {
  as?: T
  styleVars?: Record<string, string | number | undefined>
}

/** The shared keys, each typed by all the parts that have it */
type DevupDefaultSharedProps<T extends keyof React.JSX.IntrinsicElements> = [
  DevupDefaultSharedKeys<T>,
] extends [never]
  ? object
  : Pick<
      DevupDefaultComponentMergedProps<T>,
      Extract<
        DevupDefaultSharedKeys<T>,
        keyof DevupDefaultComponentMergedProps<T>
      >
    >

/*
 * `DevupDefaultComponentMergedProps<T>` of each element a component renders by
 * default, written as an interface: the same props, which the checker reads
 * from the parts once instead of combining the members of an intersection for
 * each use. Each part leaves out the keys another part has, and those come
 * from the intersection itself, so every prop is typed as in the
 * intersection. Component declarations put this overload first for fast
 * resolution and last so Parameters<typeof Component> keeps describing the
 * default element.
 */

/** The props of `Box`, `Flex`, `Grid`, `VStack` and `Center` */
export interface DevupDefaultDivProps
  extends
    DevupDefaultOwnElementProps<'div'>,
    DevupDefaultOwnChildrenProps<'div'>,
    DevupDefaultOwnPropsProp<'div'>,
    DevupDefaultPart<DevupCommonProps, DevupDefaultSharedKeys<'div'>>,
    DevupDefaultPart<DevupSelectorProps, DevupDefaultSharedKeys<'div'>>,
    DevupDefaultPart<DevupThemeSelectorProps, DevupDefaultSharedKeys<'div'>>,
    DevupDefaultPart<
      DevupComponentOwnProps<'div'>,
      DevupDefaultSharedKeys<'div'>
    >,
    DevupDefaultSharedProps<'div'> {}

/** The props of `Text` */
export interface DevupDefaultSpanProps
  extends
    DevupDefaultOwnElementProps<'span'>,
    DevupDefaultOwnChildrenProps<'span'>,
    DevupDefaultOwnPropsProp<'span'>,
    DevupDefaultPart<DevupCommonProps, DevupDefaultSharedKeys<'span'>>,
    DevupDefaultPart<DevupSelectorProps, DevupDefaultSharedKeys<'span'>>,
    DevupDefaultPart<DevupThemeSelectorProps, DevupDefaultSharedKeys<'span'>>,
    DevupDefaultPart<
      DevupComponentOwnProps<'span'>,
      DevupDefaultSharedKeys<'span'>
    >,
    DevupDefaultSharedProps<'span'> {}

/** The props of `Image` */
export interface DevupDefaultImgProps
  extends
    DevupDefaultOwnElementProps<'img'>,
    DevupDefaultOwnChildrenProps<'img'>,
    DevupDefaultOwnPropsProp<'img'>,
    DevupDefaultPart<DevupCommonProps, DevupDefaultSharedKeys<'img'>>,
    DevupDefaultPart<DevupSelectorProps, DevupDefaultSharedKeys<'img'>>,
    DevupDefaultPart<DevupThemeSelectorProps, DevupDefaultSharedKeys<'img'>>,
    DevupDefaultPart<
      DevupComponentOwnProps<'img'>,
      DevupDefaultSharedKeys<'img'>
    >,
    DevupDefaultSharedProps<'img'> {}

/** The props of `Input` */
export interface DevupDefaultInputProps
  extends
    DevupDefaultOwnElementProps<'input'>,
    DevupDefaultOwnChildrenProps<'input'>,
    DevupDefaultOwnPropsProp<'input'>,
    DevupDefaultPart<DevupCommonProps, DevupDefaultSharedKeys<'input'>>,
    DevupDefaultPart<DevupSelectorProps, DevupDefaultSharedKeys<'input'>>,
    DevupDefaultPart<DevupThemeSelectorProps, DevupDefaultSharedKeys<'input'>>,
    DevupDefaultPart<
      DevupComponentOwnProps<'input'>,
      DevupDefaultSharedKeys<'input'>
    >,
    DevupDefaultSharedProps<'input'> {}

/** The props of `Button` */
export interface DevupDefaultButtonProps
  extends
    DevupDefaultOwnElementProps<'button'>,
    DevupDefaultOwnChildrenProps<'button'>,
    DevupDefaultOwnPropsProp<'button'>,
    DevupDefaultPart<DevupCommonProps, DevupDefaultSharedKeys<'button'>>,
    DevupDefaultPart<DevupSelectorProps, DevupDefaultSharedKeys<'button'>>,
    DevupDefaultPart<DevupThemeSelectorProps, DevupDefaultSharedKeys<'button'>>,
    DevupDefaultPart<
      DevupComponentOwnProps<'button'>,
      DevupDefaultSharedKeys<'button'>
    >,
    DevupDefaultSharedProps<'button'> {}

export type DevupComponentBaseProps<T extends React.ElementType> =
  NoInfer<T> extends string
    ? React.ComponentProps<NoInfer<T>> & {
        props?: FilterChildren<React.ComponentProps<NoInfer<T>>>
      }
    : DevupComponentAdditionalProps<NoInfer<T>>

export type DevupElementTypeProps<T extends React.ElementType> =
  T extends string ? React.ComponentProps<T> : object

export type DevupComponentAdditionalProps<
  T extends React.ElementType,
  P extends React.ComponentProps<T> = React.ComponentProps<T>,
> = (Partial<P> extends P
  ? {
      props?: FilterChildren<P>
    }
  : {
      props: FilterChildren<P>
    }) &
  (P extends { children: infer U }
    ? {
        children: U
      }
    : P extends { children?: infer U }
      ? {
          children?: U
        }
      : object)

type FilterChildren<T> = Omit<T, 'children'>
