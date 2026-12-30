import { Dropdown } from '@devup-ui/components'

const SIZES = [
  { label: '小', value: 's' },
  { label: '中', value: 'm' },
  { label: '大', value: 'l' },
]

export default function Colors() {
  return (
    <Dropdown
      aria-label="サイズ"
      colors={{ primary: '#2CA353', primaryBackground: '#2CA35326' }}
      defaultValue="m"
      options={SIZES}
    />
  )
}
