import { Slider } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop to change the track, the handle and what is around it.
 */
export default function Colors() {
  return (
    <Slider
      aria-label="Temperature"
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
