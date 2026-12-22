import { DatePicker } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the day that is picked (`primary`), what is under the mouse (`primaryBackground`), the part that is typed (`primary20`), the icon and the rest.
 */
export default function Colors() {
  return (
    <DatePicker
      aria-label="Harvest"
      colors={{
        active: '#2CA35333',
        icon: '#2CA353',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryBackground: '#2CA3531A',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue="2024-11-21"
    />
  )
}
