import { Slider } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Parts() {
  return (
    <Flex flexDirection="column" gap="20px">
      <Slider aria-label="음량" defaultValue={40} showInput={false} />
      <Slider
        aria-label="밝기"
        defaultValue={70}
        showInput={false}
        showRange={false}
      />
    </Flex>
  )
}
