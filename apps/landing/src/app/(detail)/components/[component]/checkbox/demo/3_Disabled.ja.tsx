import { Checkbox } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Disabled() {
  return (
    <VStack gap="8px">
      <Checkbox disabled>未選択</Checkbox>
      <Checkbox defaultChecked disabled>
        選択済み
      </Checkbox>
    </VStack>
  )
}
