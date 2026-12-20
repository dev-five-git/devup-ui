// What a project exports without writing its type: emitting its declaration
// names the type the package gave it, which the package has to export
import {
  Box,
  css,
  keyframes,
  styled,
  stylex as namespace,
} from '@devup-ui/react'
import * as compat from '@devup-ui/react/compat'
import * as scale from '@devup-ui/react/scale'
import * as styledComponent from '@devup-ui/react/styled-component'
import * as stylex from '@devup-ui/react/stylex'

export const className = css({ bg: 'red' })
export const Card = styled.div({ bg: 'red' })
export const Panel = styled(Box)({ bg: 'red' })
export const Title = styled.button`
  color: red;
`
export const Link = styled('a')<{ $active: boolean }>({ color: 'red' })
export const animation = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
})
export function props(value: Parameters<typeof Box>[0]) {
  return value
}
export const element = <Box bg="red" />

export const styles = stylex.create({ root: { color: 'red' } })
export const constants = stylex.defineConsts({ gap: 1 })
export const variables = stylex.defineVars({ color: 'red' })
export const theme = stylex.createTheme(variables, { color: 'blue' })
export const contract = stylex.createThemeContract({ color: null })
export const included = stylex.include(styles.root)
export const styleProps = stylex.props(styles.root)
export const styleAttrs = stylex.attrs(styles.root)
export const marker = stylex.defineMarker()
export const fallback = stylex.firstThatWorks('a', 'b')
export const namespaced = namespace.create({ root: { color: 'blue' } })

export const entries = {
  ...compat,
  ...scale,
  ...styledComponent,
  ...stylex,
}
