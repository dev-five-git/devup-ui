import { PeriodPicker } from '@devup-ui/components'

export default function Disabled() {
  return (
    <PeriodPicker
      aria-label="契約期間"
      defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
      disabled
      locale="ja"
    />
  )
}
