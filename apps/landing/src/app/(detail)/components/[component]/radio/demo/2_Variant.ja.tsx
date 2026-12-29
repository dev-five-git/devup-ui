import { RadioGroup } from '@devup-ui/components'

export default function ButtonVariant() {
  return (
    <RadioGroup
      defaultValue="option1"
      options={[
        { value: 'option1', label: 'オプション1' },
        { value: 'option2', label: 'オプション2' },
        { value: 'option3', label: 'オプション3' },
      ]}
      variant="button"
    />
  )
}
