'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Action**
 * Use `action` for a button at the bottom, and `cancelLabel` for a text under it that closes the sheet.
 */
export default function Action() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Notifications</Button>
      <BottomSheet
        action={{ label: 'Turn on', onClick: close }}
        aria-label="Notifications"
        cancelLabel="Not now"
        onClose={close}
        open={open}
      >
        We tell you when someone answers you. You can turn this off in the
        settings.
      </BottomSheet>
    </>
  )
}
