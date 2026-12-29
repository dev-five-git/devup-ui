import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Required() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-required" required>
        이름
      </Label>
      <Input id="label-demo-required" placeholder="홍길동" required />
    </VStack>
  )
}
