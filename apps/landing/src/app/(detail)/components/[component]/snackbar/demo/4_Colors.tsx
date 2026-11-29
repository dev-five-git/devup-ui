'use client'

import { Button, Snackbar } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the snackbar (`background`), its text (`text`), the action (`action`) and the icons (`success`, `error`).
 */
export default function Colors() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Subscribe</Button>
      <Snackbar
        colors={{ background: '#2E2A4D', success: '#2CA353' }}
        message="Subscribed to the newsletter"
        onClose={() => setOpen(false)}
        open={open}
        variant="success"
      />
    </>
  )
}
