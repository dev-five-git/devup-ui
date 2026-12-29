'use client'

import { Button, useSnackbar } from '@devup-ui/components'

export default function Action() {
  const { show } = useSnackbar()

  return (
    <Button
      onClick={() =>
        show({
          action: {
            label: '되돌리기',
            onClick: () => show({ message: '파일을 되살렸습니다' }),
          },
          message: '파일을 지웠습니다',
        })
      }
    >
      지우기
    </Button>
  )
}
