import { TimePicker } from '@devup-ui/components'

/**
 * **Error**
 * Use `error` and `errorMessage` to tell what is wrong with it.
 */
export default function Error() {
  return (
    <TimePicker
      aria-label="Departure"
      error
      errorMessage="Pick the time it leaves"
    />
  )
}
