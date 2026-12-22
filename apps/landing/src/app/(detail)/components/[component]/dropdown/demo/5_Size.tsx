import { Dropdown } from '@devup-ui/components'

const UNITS = [
  { label: 'Kilometers', value: 'km' },
  { label: 'Miles', value: 'mi' },
]

/**
 * **Size**
 * It is as wide as what is around it. Use `width` for a width of its own, and `height` in pixels.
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
