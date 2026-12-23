import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Required**
 * Use `required` for a star after the label of a field that has to be filled in. The field needs `required` of its own, which is what a form and a screen reader go by.
 */
export default function Required() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-required" required>
        Name
      </Label>
      <Input id="label-demo-required" placeholder="devup" required />
    </VStack>
  )
}
