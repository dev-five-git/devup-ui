import { Pagination } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Variant() {
  return (
    <VStack gap="20px">
      <Pagination aria-label="四角" defaultPage={3} totalPages={5} />
      <Pagination
        aria-label="丸"
        defaultPage={3}
        totalPages={5}
        variant="circle"
      />
      <Pagination
        aria-label="透明"
        defaultPage={3}
        totalPages={5}
        variant="clear"
      />
    </VStack>
  )
}
