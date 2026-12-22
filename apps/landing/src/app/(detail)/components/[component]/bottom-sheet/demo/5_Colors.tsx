'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the sheet and what covers the page.
 */
export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Share</Button>
      <BottomSheet
        action={{ label: 'Copy the link', onClick: close }}
        aria-label="Share"
        colors={{
          backdrop: '#0B2545B3',
          handle: '#2CA353',
          primary: '#2CA353',
        }}
        onClose={close}
        open={open}
      >
        Anyone with the link can see this page.
      </BottomSheet>
    </>
  )
}
