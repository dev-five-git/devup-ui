'use client'

import { Button, useSnackbar } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Duration**
 * Use `duration` for the milliseconds a snackbar stays, or `null` to keep it until `close` is called with the id `show` gives.
 */
export default function Duration() {
  const { close, show } = useSnackbar()
  const [upload, setUpload] = useState<string>()

  return (
    <Button
      onClick={() => {
        if (upload) {
          close(upload)
          setUpload(undefined)
          show({ message: 'Uploaded' })
        } else {
          setUpload(
            show({ duration: null, message: 'Uploading…', type: 'warning' }),
          )
        }
      }}
    >
      {upload ? 'Finish' : 'Upload'}
    </Button>
  )
}
