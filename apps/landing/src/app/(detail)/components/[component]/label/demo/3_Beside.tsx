import { Input, Label } from '@devup-ui/components'
import { Box, Flex } from '@devup-ui/react'

/**
 * **Beside the Field**
 * Put the label and its field in a row to place the label beside the field.
 */
export default function Beside() {
  return (
    <Flex alignItems="center" flexWrap="wrap" gap="10px">
      <Box flexShrink="0" w="70px">
        <Label help="We only use it to sign you in" htmlFor="label-demo-email">
          Email
        </Label>
      </Box>
      <Input id="label-demo-email" placeholder="name@example.com" />
    </Flex>
  )
}
