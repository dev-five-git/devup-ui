import { ThemeButton } from '@devup-ui/components'

const ICON = 'var(--primaryLine, var(--primary, light-dark(#634AF8, #9E95FF)))'

/**
 * **Colors**
 * Use the `colors` prop to change the icon (`text`) and the focus ring (`primaryFocus`). Here the icon goes by the main color of the theme.
 */
export default function Colors() {
  return <ThemeButton colors={{ text: ICON }} />
}
