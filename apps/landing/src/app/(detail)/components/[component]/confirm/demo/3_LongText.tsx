'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 12 },
  (_, index) =>
    `${index + 1}. We keep what you upload until you delete it, and for thirty days after that.`,
).join('\n\n')

/**
 * **Long Text**
 * A message taller than the screen scrolls between the title and the buttons.
 */
export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Read the terms</Button>
      <Confirm
        confirmLabel="Agree"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="Do you agree to the terms?"
      >
        {TERMS}
      </Confirm>
    </>
  )
}
