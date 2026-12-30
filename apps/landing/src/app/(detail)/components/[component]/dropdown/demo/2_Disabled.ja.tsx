import { Dropdown } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const PLANS = [
  { label: '無料', value: 'free' },
  { label: 'チーム', value: 'team' },
  { disabled: true, label: 'エンタープライズ', value: 'enterprise' },
]

export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Dropdown
        aria-label="現在のプラン"
        defaultValue="free"
        disabled
        options={PLANS}
      />
      <Dropdown aria-label="新しいプラン" defaultValue="team" options={PLANS} />
    </Flex>
  )
}
