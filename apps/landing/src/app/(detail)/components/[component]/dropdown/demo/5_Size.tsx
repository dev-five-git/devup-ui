import { Dropdown } from '@devup-ui/components'

const UNITS = [
  { label: 'Kilometers', value: 'km' },
  { label: 'Miles', value: 'mi' },
]

/**
 * **Size**
 * It is 200px wide and 40px tall. Use `width` for another width, `100%` for that of what it is in, and `height` in pixels.
 */
export default function Size() {
  return (
    <Dropdown
      aria-label="Unit"
      defaultValue="km"
      height={40}
      options={UNITS}
      width={160}
    />
  )
}
