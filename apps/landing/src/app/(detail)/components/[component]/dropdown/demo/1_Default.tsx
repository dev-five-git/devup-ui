import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const COUNTRIES = [
  { label: 'Canada', value: 'ca' },
  { label: 'Germany', value: 'de' },
  { label: 'Japan', value: 'jp' },
  { label: 'Korea', value: 'kr' },
]

/**
 * **Default**
 * Give it `options` and a name, by a `Label` or an `aria-label`. It opens with a press, the arrow keys, Enter or Space, and typing goes to the option that starts so.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Label htmlFor="country">Country</Label>
      <Dropdown id="country" options={COUNTRIES} placeholder="Choose one" />
    </Flex>
  )
}
