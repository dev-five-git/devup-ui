import { Pagination } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Variant**
 * Use the `variant` prop to choose between `square`, `circle` and `clear`.
 */
export default function Variant() {
  return (
    <VStack gap="20px">
      <Pagination aria-label="Square" defaultPage={3} totalPages={5} />
      <Pagination
        aria-label="Circle"
        defaultPage={3}
        totalPages={5}
        variant="circle"
      />
      <Pagination
        aria-label="Clear"
        defaultPage={3}
        totalPages={5}
        variant="clear"
      />
    </VStack>
  )
}
