'use client'

import { Button, Snackbar } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Default**
 * Show a short message with `open` and `message`, and close it in `onClose`, which is called after `duration` (4 seconds by default). The timer pauses while the snackbar is hovered or focused. It is a polite `status`, so screen readers announce it without interrupting.
 */
export default function Default() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Save draft</Button>
      <Snackbar
        message="Draft saved"
        onClose={() => setOpen(false)}
        open={open}
      />
    </>
  )
}
