import { RadioGroup } from '@devup-ui/components'

/**
 * **Direction**
 * Use `direction="column"` to stack radio buttons vertically. Without it, they are in a row from 768px and in a column below.
 */
export default function Column() {
  return (
    <RadioGroup
      defaultValue="option1"
      direction="column"
      options={[
        { value: 'option1', label: 'Option 1' },
        { value: 'option2', label: 'Option 2' },
        { value: 'option3', label: 'Option 3' },
      ]}
    />
  )
}
