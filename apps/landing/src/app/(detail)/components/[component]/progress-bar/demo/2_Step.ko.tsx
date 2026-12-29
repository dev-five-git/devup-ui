import { ProgressBar } from '@devup-ui/components'

export default function Step() {
  return <ProgressBar label="배송 정보" max={5} value={2} variant="step" />
}
