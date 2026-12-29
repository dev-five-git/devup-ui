import { RadioGroup } from '@devup-ui/components'

export default function OneDisabled() {
  return (
    <RadioGroup
      defaultValue="option1"
      label="お届け日"
      options={[
        { value: 'option1', label: '今日' },
        { value: 'option2', label: '明日' },
        { disabled: true, value: 'option3', label: '日曜日' },
      ]}
    />
  )
}
