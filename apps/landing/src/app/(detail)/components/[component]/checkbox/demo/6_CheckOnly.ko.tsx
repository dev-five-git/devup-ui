import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function CheckOnly() {
  return (
    <VStack gap="16px">
      <Checkbox defaultChecked variant="check">
        이용약관
      </Checkbox>
      <Checkbox variant="check">마케팅 정보 수신</Checkbox>
      <Checkbox defaultChecked disabled variant="check">
        개인정보 처리방침
      </Checkbox>
      <Checkbox disabled variant="check">
        위치 정보 이용
      </Checkbox>
    </VStack>
  )
}
