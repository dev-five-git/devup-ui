import { Label, PeriodPicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Type both days, which the calendar shows as they are typed, or pick them there, where they count once they are confirmed. Without a mouse, a sheet asks for the start and then for the end. The value has a `start` and an `end` such as `2024-11-12`.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="stay">Days of the stay</Label>
      <PeriodPicker
        defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
        id="stay"
      />
    </Flex>
  )
}
