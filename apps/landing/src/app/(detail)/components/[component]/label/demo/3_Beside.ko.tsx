import { Input, Label } from '@devup-ui/components'
import { Box, Flex } from '@devup-ui/react'

export default function Beside() {
  return (
    <Flex alignItems="center" flexWrap="wrap" gap="8px">
      <Box flexShrink="0" w="70px">
        <Label help="로그인할 때만 씁니다" htmlFor="label-demo-email">
          이메일
        </Label>
      </Box>
      <Input id="label-demo-email" placeholder="name@example.com" />
    </Flex>
  )
}
