import { DatePicker, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Type the date, or pick it in the calendar, which shows the date as it is typed. Arrow keys change the part of the date they are in, and move over the days of the calendar. The value is a string such as `2024-11-21`.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="visit">Date of the visit</Label>
      <DatePicker defaultValue="2024-11-21" id="visit" />
    </Flex>
  )
}
