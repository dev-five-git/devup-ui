import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Colors**
 * Use the `colors` prop to change the label (`text`) and its info icon (`icon`).
 */
export default function Colors() {
  return (
    <VStack gap="10px">
      <Label
        colors={{ icon: '#2CA353', text: '#2CA353' }}
        help="Letters and numbers only"
        htmlFor="label-demo-code"
      >
        Code
      </Label>
      <Input id="label-demo-code" placeholder="DEVUP24" />
    </VStack>
  )
}
