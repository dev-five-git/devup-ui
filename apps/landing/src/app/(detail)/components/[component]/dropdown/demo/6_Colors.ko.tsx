import { Dropdown } from '@devup-ui/components'

const SIZES = [
  { label: '작게', value: 's' },
  { label: '보통', value: 'm' },
  { label: '크게', value: 'l' },
]

export default function Colors() {
  return (
    <Dropdown
      aria-label="크기"
      colors={{ primary: '#2CA353', primaryBackground: '#2CA35326' }}
      defaultValue="m"
      options={SIZES}
    />
  )
}
