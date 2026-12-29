import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

// Text on the page goes by `primaryText`, and icons by `primaryLine`
const TEXT = 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
const ICON = 'var(--primaryLine, var(--primary, light-dark(#634AF8, #9E95FF)))'

export default function Colors() {
  return (
    <VStack gap="8px">
      <Label
        colors={{ icon: ICON, text: TEXT }}
        help="영문과 숫자만 쓸 수 있습니다"
        htmlFor="label-demo-code"
      >
        코드
      </Label>
      <Input id="label-demo-code" placeholder="DEVUP24" />
    </VStack>
  )
}
