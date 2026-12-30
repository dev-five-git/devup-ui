import { Input } from '@devup-ui/components'

export default function ErrorDemo() {
  return (
    <Input
      error
      errorMessage="必ず入力してください"
      placeholder="名前を入力してください"
    />
  )
}
