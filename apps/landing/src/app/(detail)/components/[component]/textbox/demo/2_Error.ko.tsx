import { Input } from '@devup-ui/components'

export default function ErrorDemo() {
  return (
    <Input
      error
      errorMessage="꼭 입력해야 합니다"
      placeholder="이름을 입력해 주세요"
    />
  )
}
