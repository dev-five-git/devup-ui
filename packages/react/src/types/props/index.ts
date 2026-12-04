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

export interface DevupComponentProps<
  T extends React.ElementType,
> extends DevupPropsWithTheme {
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

// Component declarations put this overload first for fast resolution and last
// so Parameters<typeof Component> keeps describing the default element.
export type DevupDefaultComponentMergedProps<
  T extends keyof React.JSX.IntrinsicElements,
> = Omit<
  DevupIntrinsicProps<T>,
  DevupDefaultIntrinsicPropConflicts | 'children'
> &
  DevupDefaultChildrenProps<DevupIntrinsicProps<T>> & {
    props?: FilterChildren<DevupIntrinsicProps<T>>
  } & DevupComponentProps<T>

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
