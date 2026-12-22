'use client'

import { DatePicker } from '@devup-ui/components'

/**
 * **Limits**
 * Use `min` and `max` for the first and the last day there is, and `isDateDisabled` for days between them. A date that is typed and cannot be picked is told, and not taken.
 */
export default function Limits() {
  return (
    <DatePicker
      aria-label="Delivery"
      defaultValue="2024-11-13"
      isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
      max="2024-12-20"
      min="2024-11-05"
    />
  )
}
