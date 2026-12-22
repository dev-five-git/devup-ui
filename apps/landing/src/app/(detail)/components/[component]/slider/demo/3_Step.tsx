import { Slider } from '@devup-ui/components'

/**
 * **Step**
 * Use `step` for the distance between two values.
 */
export default function Step() {
  return <Slider aria-label="Opacity" defaultValue={0.4} max={1} step={0.1} />
}
