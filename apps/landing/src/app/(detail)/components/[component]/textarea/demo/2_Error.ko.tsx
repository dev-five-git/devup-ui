import { Textarea } from '@devup-ui/components'

export default function Error() {
  return (
    <Textarea
      error
      errorMessage="10자 이상 입력해 주세요"
      placeholder="요청 내용을 입력해 주세요"
    />
  )
}
