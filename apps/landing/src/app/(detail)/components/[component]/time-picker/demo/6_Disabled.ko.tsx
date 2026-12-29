import { TimePicker } from '@devup-ui/components'

export default function Disabled() {
  return (
    <TimePicker
      aria-label="마감 시간"
      defaultValue="18:00"
      disabled
      locale="ko"
    />
  )
}
