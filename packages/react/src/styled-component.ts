import {
  type ElementType,
  forwardRef,
  type ForwardRefExoticComponent,
  type Ref,
} from 'react'
import { jsx } from 'react/jsx-runtime'

/** The props a compiled styled component takes and passes on */
interface StyledProps {
  [prop: string]: unknown
  as?: ElementType
  className?: string
  forwardedAs?: unknown
  style?: unknown
}

/**
 * The component `base` gives, without the classes Emotion's `target` gives
 * it when it has them
 */
function rendered(base: () => ElementType): ElementType {
  const component = base() as ElementType & { __devupBase?: ElementType }
  return component.__devupBase || component
}

/**
 * The component a styled component compiles to when it renders a tag, or
 * another component, with classes the build computed: the build writes one
 * call per component instead of the same wrapper each time.
 *
 * It renders `as`, or `tag`, with its props but `$` props and `omit`, the
 * ref it is given, `forwardedAs` as `as`, `classes` before `className`, and
 * `style`; `styledComponentId` marks it for `isStyledComponent`. Every class
 * is known before it runs: it styles nothing.
 *
 * `tag` is the tag's name, or a function giving the component it extends.
 * That function is called only when a render has no `as`, never when the
 * component is defined, so the component it gives may be declared later or
 * come from a module that imports this one.
 */
export function __devupStyledComponent(
  tag: Extract<ElementType, string> | (() => ElementType),
  classes: string,
  omit: readonly string[] = ['theme'],
): ForwardRefExoticComponent<StyledProps> & { styledComponentId: string } {
  const component = forwardRef(
    (
      {
        style,
        className,
        as = typeof tag === 'string' ? tag : rendered(tag),
        forwardedAs,
        ...rest
      }: StyledProps,
      ref: Ref<unknown>,
    ) =>
      jsx(as, {
        ...Object.fromEntries(
          Object.entries(rest).filter(
            ([k]) => k[0] !== '$' && !omit.includes(k),
          ),
        ),
        ref,
        as: forwardedAs,
        className: classes
          ? className
            ? `${classes} ${className}`
            : classes
          : className,
        style,
      }),
  ) as ForwardRefExoticComponent<StyledProps> & { styledComponentId: string }
  component.styledComponentId = 'devup'
  return component
}
