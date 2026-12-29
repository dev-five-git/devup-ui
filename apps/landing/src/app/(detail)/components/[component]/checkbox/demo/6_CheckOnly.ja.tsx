import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function CheckOnly() {
  return (
    <VStack gap="16px">
      <Checkbox defaultChecked variant="check">
        利用規約
      </Checkbox>
      <Checkbox variant="check">マーケティング情報の受信</Checkbox>
      <Checkbox defaultChecked disabled variant="check">
        プライバシーポリシー
      </Checkbox>
      <Checkbox disabled variant="check">
        位置情報の利用
      </Checkbox>
    </VStack>
  )
}
