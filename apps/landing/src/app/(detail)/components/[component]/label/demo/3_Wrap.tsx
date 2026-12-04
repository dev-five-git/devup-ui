import { Label } from '@devup-ui/components'

/**
 * **Wrap**
 * A label can also wrap a native field instead of using `htmlFor`; its text becomes the field's name and clicking it toggles the field.
 */
export default function Wrap() {
  return (
    <Label>
      <input name="terms" type="checkbox" />I agree to the terms
    </Label>
  )
}
