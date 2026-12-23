import { Label, TimePicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Type the time, where 15 is 3 in the afternoon, and arrow keys change the part they are in. Without a mouse, a sheet has wheels to turn. The value is a string such as `15:43`.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Label htmlFor="meeting">Start of the meeting</Label>
      <TimePicker defaultValue="15:43" id="meeting" />
    </Flex>
  )
}
