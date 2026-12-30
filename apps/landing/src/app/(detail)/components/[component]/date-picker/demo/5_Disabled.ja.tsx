import { DatePicker } from '@devup-ui/components'

export default function Disabled() {
  return (
    <DatePicker
      aria-label="契約日"
      defaultValue="2024-11-21"
      disabled
      locale="ja"
    />
  )
}
