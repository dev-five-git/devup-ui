import { Textarea } from '@devup-ui/components'

/**
 * **Count**
 * Use `showCount` to tell how long the text is, of `maxLength` if there is one.
 */
export default function Count() {
  return (
    <Textarea
      aria-label="Introduction"
      error
      errorMessage="Write at least 10 characters"
      maxLength={500}
      placeholder="About you"
      rows={3}
      showCount
    />
  )
}
