'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Icon**
 * `icon` replaces the warning sign above the title; `icon={null}` shows none.
 */
export default function Icon() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Publish</Button>
      <Confirm
        confirmText="Publish"
        icon={null}
        onCancel={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
        open={open}
        title="Publish the post now?"
      />
    </>
  )
}
