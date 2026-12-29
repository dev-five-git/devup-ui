import { Dropdown } from '@devup-ui/components'

const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  label: `${String(hour).padStart(2, '0')}:00`,
  value: String(hour),
}))

export default function ManyOptions() {
  return <Dropdown aria-label="時刻" defaultValue="9" options={HOURS} />
}
