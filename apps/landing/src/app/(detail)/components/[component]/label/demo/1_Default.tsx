import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Default**
 * Link the label to its field with `htmlFor` and the `id` of the field, so pressing the label focuses the field and screen readers name it. Leave 8px between the two.
 */
export default function Default() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-name">Name</Label>
      <Input id="label-demo-name" placeholder="devup" />
    </VStack>
  )
}
