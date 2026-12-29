import { Select } from '@devup-ui/components'

export default function WithOptions() {
  return (
    <Select
      options={[
        { label: '옵션 1', value: 'option1' },
        { label: '옵션 2', value: 'option2' },
        { label: '옵션 3', value: 'option3', disabled: true },
      ]}
    >
      옵션 선택
    </Select>
  )
}
