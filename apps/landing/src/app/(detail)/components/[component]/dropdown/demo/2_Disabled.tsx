import { Dropdown } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const PLANS = [
  { label: 'Free', value: 'free' },
  { label: 'Team', value: 'team' },
  { disabled: true, label: 'Enterprise', value: 'enterprise' },
]

/**
 * **Disabled**
 * Use `disabled` for the field, or for one of its options.
 */
export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Dropdown
        aria-label="Your plan"
        defaultValue="free"
        disabled
        options={PLANS}
      />
      <Dropdown aria-label="New plan" defaultValue="team" options={PLANS} />
    </Flex>
  )
}
