import { Button } from '@devup-ui/components'
import { Box, css } from '@devup-ui/react'

export default function Danger() {
  return (
    <Box w="100%">
      <Box display="flex" flexWrap="wrap" gap="12px" marginBottom="16px">
        <Button className={css({ h: 'min-content' })} danger size="sm">
          삭제 sm
        </Button>
        <Button className={css({ h: 'min-content' })} danger size="md">
          삭제 md
        </Button>
        <Button className={css({ h: 'min-content' })} danger size="lg">
          삭제 lg
        </Button>
      </Box>
    </Box>
  )
}
