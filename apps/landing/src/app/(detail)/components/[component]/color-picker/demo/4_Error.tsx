import { ColorPicker } from '@devup-ui/components'

/**
 * **Error**
 * Use `error` and `errorMessage` to tell what is wrong with it.
 */
export default function Error() {
  return (
    <ColorPicker
      aria-label="Text"
      defaultValue="#D6D7DE"
      error
      errorMessage="Too faint to read"
    />
  )
}
