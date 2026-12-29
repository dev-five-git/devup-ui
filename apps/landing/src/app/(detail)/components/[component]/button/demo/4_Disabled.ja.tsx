import { Button } from '@devup-ui/components'
import { Box, css, Flex } from '@devup-ui/react'

export default function Disabled() {
  return (
    <Box w="100%">
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ height: 'min-content' })}
          disabled
          variant="primary"
        >
          保存
        </Button>
        <Button className={css({ height: 'min-content' })} disabled>
          キャンセル
        </Button>
      </Flex>
    </Box>
  )
}
