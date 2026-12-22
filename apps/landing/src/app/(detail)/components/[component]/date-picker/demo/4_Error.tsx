import { DatePicker } from '@devup-ui/components'

/**
 * **Error**
 * Use `error` and `errorMessage` to tell what is wrong with it.
 */
export default function Error() {
  return (
    <DatePicker
      aria-label="Start"
      error
      errorMessage="Pick the day it starts"
    />
  )
}
