import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Disabled**
 * Use `disabled` to dim the label next to a disabled field. Use the `colors` prop to change the text (`text`), the asterisk (`required`) and the dimmed text (`disabledText`).
 */
export default function Disabled() {
  return (
    <VStack gap="16px">
      <VStack gap="8px">
        <Label disabled htmlFor="label-demo-id">
          User ID
        </Label>
        <Input defaultValue="devup" disabled id="label-demo-id" />
      </VStack>
      <VStack gap="8px">
        <Label
          colors={{ text: '#2CA353', required: '#2CA353' }}
          htmlFor="label-demo-code"
          required
        >
          Invite code
        </Label>
        <Input id="label-demo-code" placeholder="ABCD-1234" required />
      </VStack>
    </VStack>
  )
}
