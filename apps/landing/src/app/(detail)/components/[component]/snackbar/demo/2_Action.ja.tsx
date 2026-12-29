'use client'

import { Button, useSnackbar } from '@devup-ui/components'

export default function Action() {
  const { show } = useSnackbar()

  return (
    <Button
      onClick={() =>
        show({
          action: {
            label: '元に戻す',
            onClick: () => show({ message: 'ファイルを復元しました' }),
          },
          message: 'ファイルを削除しました',
        })
      }
    >
      削除
    </Button>
  )
}
