/* eslint-disable @typescript-eslint/no-unused-expressions */
import { Box, css, styled } from '../src'
import { createGlobalStyle } from '../src/compat'
import type { StyledComponent } from '../src/utils/styled'

declare const active: boolean

// TOOL-14: the forms the build compiles on a styled component.
export const Attrs = styled.button.attrs({ type: 'button' })<{
  $active: boolean
}>`
  color: ${(props) => (props.$active ? 'red' : 'blue')};
`
export const FromProps = styled.div.attrs((props) => ({
  role: props.theme ? 'note' : undefined,
}))({ p: 1 })
export const Configured = styled.span
  .withConfig({
    shouldForwardProp: (prop) => prop !== '$active',
    displayName: 'Configured',
  })
  .attrs({ title: 'a' })`color: red;`
export const Rendered = styled('div')`
  color: red;
`.withComponent('aside')
export const OfBox = styled(Box).attrs({ p: 1 })({ m: 2 })
export const Plain = styled('div', { p: 1 })
export const Curried = styled.div({ bg: 'red', _hover: { bg: 'blue' } })
export const Global = createGlobalStyle`body { margin: ${0}px; }`
export const element = (
  <>
    <Attrs $active={active} />
    <Rendered />
    <Plain id="a" />
  </>
)
export const className = css({ p: 1 })

// @ts-expect-error the attrs of a tag are props of that tag
styled.div.attrs({ href: '/docs' })``
// @ts-expect-error `withConfig` takes the config object
styled.div.withConfig('name')``
// @ts-expect-error styles must be a rule object, CSS text or a condition between them
styled.div(() => ({ color: 'red' }))
// @ts-expect-error a component renders a tag or a component, not a number
styled(1)
// @ts-expect-error a global style takes no function interpolation: it is evaluated at build time
createGlobalStyle`body { color: ${(props: { foreground: string }) => props.foreground}; }`

// The template call has a signature for CSS text and one for a rule object:
// both give the component the same props as one signature taking either did.
type Equal<A, B> =
  (<V>() => V extends A ? 1 : 2) extends <V>() => V extends B ? 1 : 2
    ? true
    : false
type DivProps = Record<string, unknown> &
  React.ClassAttributes<HTMLDivElement> &
  React.HTMLAttributes<HTMLDivElement>
declare function Link(props: { href: string; className?: string }): null

export const fromText = styled.div`
  color: red;
`
export const fromRules = styled.div({ bg: 'red' })
export const withPropsText = styled.section<{ $active: boolean }>`
  opacity: ${(props) => (props.$active ? 1 : 0.5)};
`
export const withPropsRules = styled.section<{ $active: boolean }>({
  opacity: 1,
})
export const ofComponent = styled(Link)({ color: 'red' })
export const afterAttrs = styled.a.attrs({ href: '/' })({ color: 'red' })

export const textProps: Equal<typeof fromText, StyledComponent<DivProps>> = true
export const ruleProps: Equal<typeof fromRules, typeof fromText> = true
export const ownTextProps: Equal<
  typeof withPropsText,
  StyledComponent<
    { $active: boolean } & React.ClassAttributes<HTMLElement> &
      React.HTMLAttributes<HTMLElement>
  >
> = true
export const ownRuleProps: Equal<typeof withPropsRules, typeof withPropsText> =
  true
export const componentProps: Equal<
  typeof ofComponent,
  StyledComponent<
    Record<string, unknown> & { href: string; className?: string }
  >
> = true
export const attrsProps: Equal<
  typeof afterAttrs,
  StyledComponent<
    Record<string, unknown> &
      React.ClassAttributes<HTMLAnchorElement> &
      React.AnchorHTMLAttributes<HTMLAnchorElement>
  >
> = true

// @ts-expect-error a rule takes the values of its CSS property
styled.div({ bg: true })
// @ts-expect-error a rule object names CSS properties, shorthands and selectors only
styled.div({ colr: 'red' })
// @ts-expect-error the same holds for the styles of a component
styled(Link)({ colr: 'red' })
// @ts-expect-error and after `.attrs()`
styled.button.attrs({ type: 'button' })({ colr: 'red' })
// Each on one line, so the error is on the line the directive covers
// prettier-ignore
// @ts-expect-error an interpolation is a value or a function of the props, not an object
styled.div`color: ${{ a: 1 }};`
// prettier-ignore
// @ts-expect-error an interpolation reads the props the component takes
styled.div<{ tone: string }>`color: ${(props) => props.nope};`
// @ts-expect-error CSS text comes as a template literal, not a string
styled.div('color: red')
