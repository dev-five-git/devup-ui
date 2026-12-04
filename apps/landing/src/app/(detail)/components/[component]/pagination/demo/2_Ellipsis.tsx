import { Pagination } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Many Pages**
 * With many pages, the first and the last stay visible and an ellipsis stands for the hidden ones. `siblingCount` sets how many pages show on each side of the current one.
 */
export default function Ellipsis() {
  return (
    <VStack gap="16px">
      <Pagination defaultPage={10} totalPages={20} />
      <Pagination defaultPage={10} siblingCount={0} totalPages={20} />
    </VStack>
  )
}
