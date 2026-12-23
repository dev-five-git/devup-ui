'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the dialog, and `icon` for a sign of your own in its circle, or `null` for none.
 */
export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Update</Button>
      <Confirm
        colors={{ backdrop: '#0B2545B3', primary: '#2CA353' }}
        confirmLabel="Update"
        icon={null}
        onCancel={close}
        onConfirm={close}
        open={open}
        title="Update now?"
      >
        It takes about a minute.
      </Confirm>
    </>
  )
}
