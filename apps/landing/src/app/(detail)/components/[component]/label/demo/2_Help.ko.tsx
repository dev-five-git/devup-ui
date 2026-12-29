import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Help() {
  return (
    <VStack gap="8px">
      <Label
        help="다른 사용자에게 이름 대신 보입니다"
        helpLabel="닉네임 설명"
        htmlFor="label-demo-nickname"
      >
        닉네임
      </Label>
      <Input id="label-demo-nickname" placeholder="데브업" />
    </VStack>
  )
}
