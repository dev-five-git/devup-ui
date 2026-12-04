import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Default**
 * Point the label at its field with `htmlFor` and the field's `id`. Clicking the label focuses the field, and assistive technology reads the label as the field's name.
 */
export default function Default() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-email">Email</Label>
      <Input id="label-demo-email" placeholder="you@example.com" />
    </VStack>
  )
}
