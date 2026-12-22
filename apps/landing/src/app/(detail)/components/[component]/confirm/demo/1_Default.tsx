'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Default**
 * Set `open` and answer `onConfirm` and `onCancel`, which Escape calls too. A press outside does not close it, and focus starts on the cancel button.
 */
export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete</Button>
      <Confirm
        onCancel={close}
        onConfirm={close}
        open={open}
        title="Delete this file?"
      >
        You cannot get it back.
      </Confirm>
    </>
  )
}
