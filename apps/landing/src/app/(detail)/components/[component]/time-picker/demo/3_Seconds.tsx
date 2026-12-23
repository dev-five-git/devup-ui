import { TimePicker } from '@devup-ui/components'

/**
 * **Seconds and the whole day**
 * Use `seconds` for a time to the second, and `hour12={false}` for hours from 0 to 23.
 */
export default function Seconds() {
  return (
    <TimePicker
      aria-label="End of the recording"
      defaultValue="15:43:11"
      hour12={false}
      seconds
    />
  )
}
