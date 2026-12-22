'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Labels**
 * Name the buttons after what they do with `confirmLabel` and `cancelLabel`. Labels too long for one row stack, with confirm above.
 */
export default function Labels() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Leave</Button>
      <Confirm
        cancelLabel="Keep on editing"
        confirmLabel="Leave without saving"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="Leave this page?"
      >
        Your changes are not saved yet.
      </Confirm>
    </>
  )
}
