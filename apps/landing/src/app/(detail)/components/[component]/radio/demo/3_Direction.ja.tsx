import { RadioGroup } from '@devup-ui/components'

export default function Column() {
  return (
    <RadioGroup
      defaultValue="option1"
      direction="column"
      options={[
        { value: 'option1', label: 'オプション1' },
        { value: 'option2', label: 'オプション2' },
        { value: 'option3', label: 'オプション3' },
      ]}
    />
  )
}
