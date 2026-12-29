import { Slider } from '@devup-ui/components'

export default function Step() {
  return <Slider aria-label="투명도" defaultValue={0.4} max={1} step={0.1} />
}
