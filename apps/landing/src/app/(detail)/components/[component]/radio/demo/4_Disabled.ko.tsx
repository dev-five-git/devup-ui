import { RadioGroup } from '@devup-ui/components'

export default function Disabled() {
  return (
    <RadioGroup
      defaultValue="option1"
      disabled
      options={[
        { value: 'option1', label: '옵션 1' },
        { value: 'option2', label: '옵션 2' },
        { value: 'option3', label: '옵션 3' },
      ]}
    />
  )
}
