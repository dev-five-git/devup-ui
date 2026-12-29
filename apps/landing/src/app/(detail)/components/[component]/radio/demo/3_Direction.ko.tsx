import { RadioGroup } from '@devup-ui/components'

export default function Column() {
  return (
    <RadioGroup
      defaultValue="option1"
      direction="column"
      options={[
        { value: 'option1', label: '옵션 1' },
        { value: 'option2', label: '옵션 2' },
        { value: 'option3', label: '옵션 3' },
      ]}
    />
  )
}
