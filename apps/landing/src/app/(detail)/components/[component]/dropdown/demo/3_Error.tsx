import { Dropdown } from '@devup-ui/components'

const SEATS = [
  { label: 'Window', value: 'window' },
  { label: 'Aisle', value: 'aisle' },
]

/**
 * **Error**
 * Use `error` with an `errorMessage`, which describes the field. With `required`, a form asks for a choice by itself before it is sent.
 */
export default function Error() {
  return (
    <Dropdown
      aria-label="Seat"
      error
      errorMessage="Choose a seat"
      options={SEATS}
      placeholder="Choose one"
    />
  )
}
