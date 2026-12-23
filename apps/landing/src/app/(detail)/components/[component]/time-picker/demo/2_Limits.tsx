import { TimePicker } from '@devup-ui/components'

/**
 * **Limits**
 * Use `min` and `max` for the first and the last time there is, and `minuteStep` for the minutes between them. A time that is typed and cannot be picked is told, and not taken.
 */
export default function Limits() {
  return (
    <TimePicker
      aria-label="Pickup"
      defaultValue="10:30"
      max="18:00"
      min="09:00"
      minuteStep={10}
    />
  )
}
