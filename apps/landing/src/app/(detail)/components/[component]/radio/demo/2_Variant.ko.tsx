import { RadioGroup } from '@devup-ui/components'

export default function ButtonVariant() {
  return (
    <RadioGroup
      defaultValue="option1"
      options={[
        { value: 'option1', label: '옵션 1' },
        { value: 'option2', label: '옵션 2' },
        { value: 'option3', label: '옵션 3' },
      ]}
      variant="button"
    />
  )
}
