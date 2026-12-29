import { DatePicker } from '@devup-ui/components'

export default function Disabled() {
  return (
    <DatePicker
      aria-label="계약일"
      defaultValue="2024-11-21"
      disabled
      locale="ko"
    />
  )
}
