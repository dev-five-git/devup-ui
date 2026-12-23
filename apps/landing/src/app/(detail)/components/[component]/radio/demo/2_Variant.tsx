import { RadioGroup } from '@devup-ui/components'

/**
 * **Variant**
 * Use `variant="button"` for buttons that are joined, and as wide as each other. The one that is chosen has a line of its own.
 */
export default function ButtonVariant() {
  return (
    <RadioGroup
      defaultValue="option1"
      options={[
        { value: 'option1', label: 'Option 1' },
        { value: 'option2', label: 'Option 2' },
        { value: 'option3', label: 'Option 3' },
      ]}
      variant="button"
    />
  )
}
