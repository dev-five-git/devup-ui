import { PeriodPicker } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the first and the last day (`primary`), the days between them (`primary20`), those up to the one under the mouse (`primaryBackground`), the icon and the rest.
 */
export default function Colors() {
  return (
    <PeriodPicker
      aria-label="Harvest"
      colors={{
        active: '#2CA35333',
        icon: '#2CA353',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryBackground: '#2CA3531A',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
    />
  )
}
