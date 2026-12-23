import { RadioGroup } from '@devup-ui/components'

/**
 * **One disabled**
 * Use `disabled` of an option to keep that one from being chosen.
 */
export default function OneDisabled() {
  return (
    <RadioGroup
      defaultValue="option1"
      label="Delivery"
      options={[
        { value: 'option1', label: 'Today' },
        { value: 'option2', label: 'Tomorrow' },
        { disabled: true, value: 'option3', label: 'Sunday' },
      ]}
    />
  )
}
