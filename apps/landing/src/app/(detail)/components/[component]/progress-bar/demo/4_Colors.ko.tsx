import { ProgressBar } from '@devup-ui/components'

export default function Colors() {
  return (
    <ProgressBar
      aria-label="저장 공간 사용량"
      colors={{ primary: '#2CA353', track: '#D9F2E1', text: '#2CA353' }}
      showValue
      value={72}
    />
  )
}
