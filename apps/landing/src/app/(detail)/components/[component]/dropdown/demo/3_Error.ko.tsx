import { Dropdown } from '@devup-ui/components'

const SEATS = [
  { label: '창가', value: 'window' },
  { label: '통로', value: 'aisle' },
]

export default function Error() {
  return (
    <Dropdown
      aria-label="좌석"
      error
      errorMessage="좌석을 선택해 주세요"
      options={SEATS}
      placeholder="좌석 선택"
    />
  )
}
