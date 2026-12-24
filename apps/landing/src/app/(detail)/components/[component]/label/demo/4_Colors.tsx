import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

// Text on the page goes by `primaryText`, and icons by `primaryLine`
const TEXT = 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
const ICON = 'var(--primaryLine, var(--primary, light-dark(#634AF8, #9E95FF)))'

/**
 * **Colors**
 * Use the `colors` prop to change the label (`text`) and its info icon (`icon`). Here they go by the main color of the theme.
 */
export default function Colors() {
  return (
    <VStack gap="8px">
      <Label
        colors={{ icon: ICON, text: TEXT }}
        help="Letters and numbers only"
        htmlFor="label-demo-code"
      >
        Code
      </Label>
      <Input id="label-demo-code" placeholder="DEVUP24" />
    </VStack>
  )
}
