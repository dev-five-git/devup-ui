import { TimePicker } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the line and what is picked (`primary`), the part that is typed (`primary20`), the icon and the rest.
 */
export default function Colors() {
  return (
    <TimePicker
      aria-label="Sunrise"
      colors={{
        icon: '#E5762F',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue="07:43"
    />
  )
}
