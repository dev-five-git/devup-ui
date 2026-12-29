import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const COUNTRIES = [
  { label: '캐나다', value: 'ca' },
  { label: '독일', value: 'de' },
  { label: '일본', value: 'jp' },
  { label: '한국', value: 'kr' },
]

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="country">나라</Label>
      <Dropdown id="country" options={COUNTRIES} placeholder="나라 선택" />
    </Flex>
  )
}
