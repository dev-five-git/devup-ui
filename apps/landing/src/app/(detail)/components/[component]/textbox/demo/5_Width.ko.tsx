import { Input } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Width() {
  return (
    <VStack gap="12px">
      <Input aria-label="너비 300px" placeholder="300px" width={300} />
      <Input aria-label="전체 너비" placeholder="100%" width="100%" />
    </VStack>
  )
}
