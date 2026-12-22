import { DatePicker } from '@devup-ui/components'

/**
 * **Disabled**
 * Use `disabled` to keep the date as it is.
 */
export default function Disabled() {
  return (
    <DatePicker aria-label="Signed on" defaultValue="2024-11-21" disabled />
  )
}
