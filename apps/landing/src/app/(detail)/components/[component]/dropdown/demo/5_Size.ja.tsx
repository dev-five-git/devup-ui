import { Dropdown } from '@devup-ui/components'

const UNITS = [
  { label: 'キロメートル', value: 'km' },
  { label: 'マイル', value: 'mi' },
]

export default function Size() {
  return (
    <Dropdown
      aria-label="単位"
      defaultValue="km"
      height={40}
      options={UNITS}
      width={160}
    />
  )
}
