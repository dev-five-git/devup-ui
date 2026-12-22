'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Default**
 * Set `open` and answer `onClose`, which a press outside, `Escape` and the handle call. Drag the handle down a third of the sheet, or flick it, to close it too. Give a sheet without a `title` an `aria-label`.
 */
export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>What is new</Button>
      <BottomSheet aria-label="What is new" onClose={close} open={open}>
        The new version is ready. It opens the next time you start the app.
      </BottomSheet>
    </>
  )
}
