import { Input, Label } from '@devup-ui/components'
import { Box, Flex } from '@devup-ui/react'

export default function Beside() {
  return (
    <Flex alignItems="center" flexWrap="wrap" gap="8px">
      <Box flexShrink="0" w="70px">
        <Label help="ログイン時にのみ使用します" htmlFor="label-demo-email">
          メール
        </Label>
      </Box>
      <Input id="label-demo-email" placeholder="name@example.com" />
    </Flex>
  )
}
