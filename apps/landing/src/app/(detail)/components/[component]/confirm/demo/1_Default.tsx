'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Default**
 * A modal `alertdialog` named by `title` and described by `description`. Focus starts on Cancel, stays inside the dialog while it is open, and goes back to the button that opened it. `Escape` cancels.
 */
export default function Default() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Leave page</Button>
      <Confirm
        description="Changes you made will not be saved."
        onCancel={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
        open={open}
        title="Leave this page?"
      />
    </>
  )
}
