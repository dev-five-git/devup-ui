import { Slider } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Parts**
 * Use `showInput` and `showRange` to leave the field or the ends out.
 */
export default function Parts() {
  return (
    <Flex flexDirection="column" gap="20px">
      <Slider aria-label="Volume" defaultValue={40} showInput={false} />
      <Slider
        aria-label="Brightness"
        defaultValue={70}
        showInput={false}
        showRange={false}
      />
    </Flex>
  )
}
