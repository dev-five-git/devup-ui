import { Dropdown, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

const COUNTRIES = [
  { label: 'カナダ', value: 'ca' },
  { label: 'ドイツ', value: 'de' },
  { label: '日本', value: 'jp' },
  { label: '韓国', value: 'kr' },
]

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="country">国</Label>
      <Dropdown id="country" options={COUNTRIES} placeholder="国を選択" />
    </Flex>
  )
}
