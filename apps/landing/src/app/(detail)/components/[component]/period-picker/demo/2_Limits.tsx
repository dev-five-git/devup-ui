'use client'

import { PeriodPicker } from '@devup-ui/components'

/**
 * **Limits**
 * Use `min` and `max` for the first and the last day there is, `maxDays` for how long a period can be, and `isDateDisabled` for days it can neither start nor end on.
 */
export default function Limits() {
  return (
    <PeriodPicker
      aria-label="Vacation"
      defaultValue={{ end: '2024-11-15', start: '2024-11-11' }}
      isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
      max="2024-12-20"
      maxDays={14}
      min="2024-10-07"
    />
  )
}
