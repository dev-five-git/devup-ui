'use client'

import { Button, useSnackbar } from '@devup-ui/components'
import { useState } from 'react'

export default function Duration() {
  const { close, show } = useSnackbar()
  const [upload, setUpload] = useState<string>()

  return (
    <Button
      onClick={() => {
        if (upload) {
          close(upload)
          setUpload(undefined)
          show({ message: '올렸습니다' })
        } else {
          setUpload(
            show({ duration: null, message: '올리는 중…', type: 'warning' }),
          )
        }
      }}
    >
      {upload ? '끝내기' : '올리기'}
    </Button>
  )
}
