import { RadioGroup } from '@devup-ui/components'

export default function OneDisabled() {
  return (
    <RadioGroup
      defaultValue="option1"
      label="배송받을 날"
      options={[
        { value: 'option1', label: '오늘' },
        { value: 'option2', label: '내일' },
        { disabled: true, value: 'option3', label: '일요일' },
      ]}
    />
  )
}
