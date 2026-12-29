'use client'

import { Snackbar } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Look() {
  return (
    <VStack gap="10px">
      <Snackbar>保存しました</Snackbar>
      <Snackbar type="error">保存できませんでした</Snackbar>
      <Snackbar
        action={{ label: '使い続ける', onClick: () => {} }}
        type="warning"
      >
        長時間操作がないため、1分後に自動的にログアウトします
      </Snackbar>
    </VStack>
  )
}
