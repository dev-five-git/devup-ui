import { ColorPicker, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Type a HEX code, or press the color to pick another one. Three digits are enough for a code on Enter or when the field loses focus. The value is always a HEX code such as `#774CC5`.
 */
export default function Default() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Label htmlFor="brand">Brand color</Label>
      <ColorPicker defaultValue="#774CC5" id="brand" />
    </Flex>
  )
}
