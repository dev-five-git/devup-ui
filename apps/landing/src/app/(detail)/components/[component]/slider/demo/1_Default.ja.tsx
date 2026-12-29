import { Label, Slider } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="budget">予算</Label>
      <Slider defaultValue={315} id="budget" max={1000} min={1} />
    </Flex>
  )
}
