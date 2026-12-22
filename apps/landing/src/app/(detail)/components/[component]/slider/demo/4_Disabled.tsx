import { Slider } from '@devup-ui/components'

/**
 * **Disabled**
 * Use `disabled` to keep the value as it is.
 */
export default function Disabled() {
  return <Slider aria-label="Limit" defaultValue={60} disabled />
}
