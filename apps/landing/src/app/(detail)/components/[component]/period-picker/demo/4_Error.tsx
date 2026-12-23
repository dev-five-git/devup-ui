import { PeriodPicker } from '@devup-ui/components'

/**
 * **Error**
 * Use `error` and `errorMessage` to tell what is wrong with it.
 */
export default function Error() {
  return (
    <PeriodPicker
      aria-label="Trip"
      error
      errorMessage="Pick the days of the trip"
    />
  )
}
