import { Dropdown } from '@devup-ui/components'

const SIZES = [
  { label: 'Small', value: 's' },
  { label: 'Medium', value: 'm' },
  { label: 'Large', value: 'l' },
]

/**
 * **Colors**
 * Use the `colors` prop to change the field and its list.
 */
export default function Colors() {
  return (
    <Dropdown
      aria-label="Size"
      colors={{ primary: '#2CA353', primaryBackground: '#2CA35326' }}
      defaultValue="m"
      options={SIZES}
    />
  )
}
