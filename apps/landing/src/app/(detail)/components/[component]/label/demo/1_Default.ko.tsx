import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Default() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-name">이름</Label>
      <Input id="label-demo-name" placeholder="홍길동" />
    </VStack>
  )
}
