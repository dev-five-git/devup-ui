import { Label, Slider } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Drag the handle, press the track, use the arrow keys or type the number. What is typed counts on Enter or when the field loses focus, and goes to the closest value there is.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Label htmlFor="budget">Budget</Label>
      <Slider defaultValue={315} id="budget" max={1000} min={1} />
    </Flex>
  )
}
