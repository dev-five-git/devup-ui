import { Input } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Width**
 * Use `width` for a number of pixels or a CSS width such as `100%`.
 */
export default function Width() {
  return (
    <VStack gap="12px">
      <Input aria-label="300 pixels" placeholder="300px" width={300} />
      <Input aria-label="The whole width" placeholder="100%" width="100%" />
    </VStack>
  )
}
