import { Dropdown } from '@devup-ui/components'

const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  label: `${String(hour).padStart(2, '0')}:00`,
  value: String(hour),
}))

/**
 * **Many Options**
 * A long list scrolls after five and a half options, and opens up where there is no room under the field.
 */
export default function ManyOptions() {
  return <Dropdown aria-label="Hour" defaultValue="9" options={HOURS} />
}
