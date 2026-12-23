import { PeriodPicker } from '@devup-ui/components'

/**
 * **Disabled**
 * Use `disabled` to keep the period as it is.
 */
export default function Disabled() {
  return (
    <PeriodPicker
      aria-label="Contract"
      defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
      disabled
    />
  )
}
