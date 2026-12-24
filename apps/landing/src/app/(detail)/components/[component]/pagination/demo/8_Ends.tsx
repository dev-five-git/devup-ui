import { Pagination } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **First and Last Numbers**
 * Use `ends="numbers"` to always show the first and the last page. `…` stands for the numbers that are left out. Where the row is narrow, only those around the current page are left.
 */
export default function Ends() {
  return (
    <VStack gap="16px">
      <Pagination defaultPage={1} ends="numbers" totalPages={12} />
      <Pagination defaultPage={6} ends="numbers" totalPages={12} />
    </VStack>
  )
}
