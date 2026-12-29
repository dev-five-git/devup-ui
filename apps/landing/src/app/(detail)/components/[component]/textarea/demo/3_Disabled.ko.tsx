import { Textarea } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Textarea
      defaultValue="이 내용은 고칠 수 없습니다."
      disabled
      placeholder="내용을 입력해 주세요"
    />
  )
}
