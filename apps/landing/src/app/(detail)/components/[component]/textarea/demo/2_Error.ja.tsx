import { Textarea } from '@devup-ui/components'

export default function Error() {
  return (
    <Textarea
      error
      errorMessage="10文字以上入力してください"
      placeholder="依頼内容を入力してください"
    />
  )
}
