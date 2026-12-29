import { Slider } from '@devup-ui/components'

export default function Step() {
  return <Slider aria-label="透明度" defaultValue={0.4} max={1} step={0.1} />
}
