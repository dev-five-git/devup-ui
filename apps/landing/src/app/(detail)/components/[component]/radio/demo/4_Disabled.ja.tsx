import { RadioGroup } from '@devup-ui/components'

export default function Disabled() {
  return (
    <RadioGroup
      defaultValue="option1"
      disabled
      options={[
        { value: 'option1', label: 'オプション1' },
        { value: 'option2', label: 'オプション2' },
        { value: 'option3', label: 'オプション3' },
      ]}
    />
  )
}
