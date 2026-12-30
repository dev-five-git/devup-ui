import { ProgressBar } from '@devup-ui/components'

export default function Colors() {
  return (
    <ProgressBar
      aria-label="ストレージ使用量"
      colors={{ primary: '#2CA353', track: '#D9F2E1', text: '#2CA353' }}
      showValue
      value={72}
    />
  )
}
