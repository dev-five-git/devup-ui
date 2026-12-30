import { Textarea } from '@devup-ui/components'

export default function Count() {
  return (
    <Textarea
      aria-label="自己紹介"
      error
      errorMessage="10文字以上入力してください"
      maxLength={500}
      placeholder="自己紹介を入力してください"
      rows={3}
      showCount
    />
  )
}
