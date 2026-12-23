import { TimePicker } from '@devup-ui/components'

/**
 * **Disabled**
 * Use `disabled` to keep the time as it is.
 */
export default function Disabled() {
  return <TimePicker aria-label="Closed at" defaultValue="18:00" disabled />
}
