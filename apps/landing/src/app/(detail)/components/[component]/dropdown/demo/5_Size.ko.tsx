import { Dropdown } from '@devup-ui/components'

const UNITS = [
  { label: '킬로미터', value: 'km' },
  { label: '마일', value: 'mi' },
]

export default function Size() {
  return (
    <Dropdown
      aria-label="단위"
      defaultValue="km"
      height={40}
      options={UNITS}
      width={160}
    />
  )
}
