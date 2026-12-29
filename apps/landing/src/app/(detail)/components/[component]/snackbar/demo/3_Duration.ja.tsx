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
          show({ message: 'アップロードしました' })
        } else {
          setUpload(
            show({
              duration: null,
              message: 'アップロード中…',
              type: 'warning',
            }),
          )
        }
      }}
    >
      {upload ? '完了' : 'アップロード'}
    </Button>
  )
}
