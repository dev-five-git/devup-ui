import { Textarea } from '@devup-ui/components'

export default function Count() {
  return (
    <Textarea
      aria-label="자기소개"
      error
      errorMessage="10자 이상 입력해 주세요"
      maxLength={500}
      placeholder="자기소개를 입력해 주세요"
      rows={3}
      showCount
    />
  )
}
