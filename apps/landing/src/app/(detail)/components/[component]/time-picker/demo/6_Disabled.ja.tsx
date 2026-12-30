import { TimePicker } from '@devup-ui/components'

export default function Disabled() {
  return (
    <TimePicker
      aria-label="締め切り時刻"
      defaultValue="18:00"
      disabled
      locale="ja"
    />
  )
}
