import { Dropdown } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const PLANS = [
  { label: '무료', value: 'free' },
  { label: '팀', value: 'team' },
  { disabled: true, label: '기업', value: 'enterprise' },
]

export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Dropdown
        aria-label="지금 요금제"
        defaultValue="free"
        disabled
        options={PLANS}
      />
      <Dropdown aria-label="새 요금제" defaultValue="team" options={PLANS} />
    </Flex>
  )
}
