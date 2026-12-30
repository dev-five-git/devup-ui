import { Dropdown } from '@devup-ui/components'

const SEATS = [
  { label: '窓側', value: 'window' },
  { label: '通路側', value: 'aisle' },
]

export default function Error() {
  return (
    <Dropdown
      aria-label="座席"
      error
      errorMessage="座席を選択してください"
      options={SEATS}
      placeholder="座席を選択"
    />
  )
}
