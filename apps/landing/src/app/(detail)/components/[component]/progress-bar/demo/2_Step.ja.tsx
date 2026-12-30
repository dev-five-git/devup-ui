import { ProgressBar } from '@devup-ui/components'

export default function Step() {
  return <ProgressBar label="配送情報" max={5} value={2} variant="step" />
}
