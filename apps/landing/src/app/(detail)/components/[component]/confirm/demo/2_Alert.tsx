'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Alert**
 * Leave `onCancel` out to tell something that has to be read. A press outside and Escape stand for the only button then.
 */
export default function Alert() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Send</Button>
      <Confirm
        confirmLabel="OK"
        onConfirm={close}
        open={open}
        title="The message was not sent"
      >
        Check your connection and try again.
      </Confirm>
    </>
  )
}
