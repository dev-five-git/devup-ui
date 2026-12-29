import { Slider } from '@devup-ui/components'

export default function Colors() {
  return (
    <Slider
      aria-label="温度"
      colors={{
        primary: '#2CA353',
        primary20: '#2CA35333',
        primary50: '#2CA35380',
      }}
      defaultValue={24}
      max={40}
    />
  )
}
