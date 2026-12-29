import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Disabled() {
  return (
    <VStack gap="8px">
      <Checkbox disabled>선택 안 됨</Checkbox>
      <Checkbox defaultChecked disabled>
        선택됨
      </Checkbox>
    </VStack>
  )
}
