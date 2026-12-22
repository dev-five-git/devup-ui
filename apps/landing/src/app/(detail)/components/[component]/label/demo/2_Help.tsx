import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Help**
 * Use `help` to explain the field in a `Tooltip`, opened from an info icon next to the label. Name the icon with `helpLabel`; it is not part of the name of the field.
 */
export default function Help() {
  return (
    <VStack gap="10px">
      <Label
        help="Shown to other users instead of your name"
        helpLabel="About the nickname"
        htmlFor="label-demo-nickname"
      >
        Nickname
      </Label>
      <Input id="label-demo-nickname" placeholder="devup" />
    </VStack>
  )
}
