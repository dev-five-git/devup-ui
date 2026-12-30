import { Textarea } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Textarea
      defaultValue="この内容は編集できません。"
      disabled
      placeholder="内容を入力してください"
    />
  )
}
