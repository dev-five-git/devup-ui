import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Help() {
  return (
    <VStack gap="8px">
      <Label
        help="ほかのユーザーには名前の代わりに表示されます"
        helpLabel="ニックネームの説明"
        htmlFor="label-demo-nickname"
      >
        ニックネーム
      </Label>
      <Input id="label-demo-nickname" placeholder="Devup" />
    </VStack>
  )
}
