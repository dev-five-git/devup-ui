import { CheckboxGroup } from '@devup-ui/components'

/**
 * **Group**
 * Use `CheckboxGroup` for several options. It is a row from 768px and a column below, unless it has a `direction`.
 */
export default function Group() {
  return (
    <CheckboxGroup
      defaultValue={['email']}
      label="News by"
      options={[
        { label: 'Email', value: 'email' },
        { label: 'Message', value: 'message' },
        { disabled: true, label: 'Letter', value: 'letter' },
      ]}
    />
  )
}
