import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Check Only**
 * Use `variant="check"` for a check without a box. Many lines, as the terms under an agreement to all, are easier to read with it. One that is off has a gray check.
 */
export default function CheckOnly() {
  return (
    <VStack gap="16px">
      <Checkbox defaultChecked variant="check">
        Terms of service
      </Checkbox>
      <Checkbox variant="check">Marketing emails</Checkbox>
      <Checkbox defaultChecked disabled variant="check">
        Privacy policy
      </Checkbox>
      <Checkbox disabled variant="check">
        Location
      </Checkbox>
    </VStack>
  )
}
