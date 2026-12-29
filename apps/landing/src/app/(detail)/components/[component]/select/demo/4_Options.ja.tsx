import { Select } from '@devup-ui/components'

export default function WithOptions() {
  return (
    <Select
      options={[
        { label: 'オプション1', value: 'option1' },
        { label: 'オプション2', value: 'option2' },
        { label: 'オプション3', value: 'option3', disabled: true },
      ]}
    >
      オプションを選択
    </Select>
  )
}
