'use client'

import { Button, useSnackbar } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  const { show } = useSnackbar()

  return (
    <Flex flexWrap="wrap" gap="10px">
      <Button onClick={() => show({ message: '저장했습니다' })}>성공</Button>
      <Button
        onClick={() => show({ message: '저장하지 못했습니다', type: 'error' })}
      >
        오류
      </Button>
      <Button
        onClick={() =>
          show({ message: '잠시 뒤 자동으로 로그아웃됩니다', type: 'warning' })
        }
      >
        경고
      </Button>
    </Flex>
  )
}
