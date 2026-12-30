import { Checkbox } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Colors() {
  return (
    <Flex flexWrap="wrap" gap="16px">
      <Checkbox colors={{ primary: '#10B981' }} defaultChecked>
        緑
      </Checkbox>
      <Checkbox colors={{ primary: 'orange' }} defaultChecked>
        オレンジ
      </Checkbox>
      <Checkbox colors={{ primary: 'steelblue' }} defaultChecked>
        青
      </Checkbox>
    </Flex>
  )
}
