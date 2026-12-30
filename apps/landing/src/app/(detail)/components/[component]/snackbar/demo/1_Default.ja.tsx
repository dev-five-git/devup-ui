'use client'

import { Button, useSnackbar } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  const { show } = useSnackbar()

  return (
    <Flex flexWrap="wrap" gap="10px">
      <Button onClick={() => show({ message: '保存しました' })}>成功</Button>
      <Button
        onClick={() => show({ message: '保存できませんでした', type: 'error' })}
      >
        エラー
      </Button>
      <Button
        onClick={() =>
          show({ message: 'まもなく自動的にログアウトします', type: 'warning' })
        }
      >
        警告
      </Button>
    </Flex>
  )
}
