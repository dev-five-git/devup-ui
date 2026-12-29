'use client'

import { Snackbar } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Look() {
  return (
    <VStack gap="10px">
      <Snackbar>저장했습니다</Snackbar>
      <Snackbar type="error">저장하지 못했습니다</Snackbar>
      <Snackbar
        action={{ label: '계속 쓰기', onClick: () => {} }}
        type="warning"
      >
        오랫동안 사용하지 않아 1분 뒤에 자동으로 로그아웃됩니다
      </Snackbar>
    </VStack>
  )
}
