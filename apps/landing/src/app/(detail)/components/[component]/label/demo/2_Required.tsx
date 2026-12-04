import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Required**
 * Use `required` to show an asterisk after the text. The asterisk is hidden from assistive technology, so also set `required` on the field to announce it.
 */
export default function Required() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-name" required>
        Name
      </Label>
      <Input id="label-demo-name" placeholder="Your name" required />
    </VStack>
  )
}
