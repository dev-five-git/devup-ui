'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the dialog (`background`, `title`, `description`), the backdrop (`overlay`), the icon (`icon`) and the confirm button (`primary`).
 */
export default function Colors() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Upgrade plan</Button>
      <Confirm
        colors={{ icon: '#2CA353', primary: '#2CA353' }}
        confirmText="Upgrade"
        description="You will be charged every month."
        onCancel={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
        open={open}
        title="Upgrade to Pro?"
      />
    </>
  )
}
