'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 16 },
  (_, index) =>
    `${index + 1}. We keep what you upload until you delete it, and for thirty days after that.`,
)

/**
 * **Long Text**
 * A sheet stops 48px below the top of the screen. What does not fit scrolls between the title and the buttons.
 */
export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Read the terms</Button>
      <BottomSheet
        action={{ label: 'Agree', onClick: close }}
        cancelLabel="Close"
        onClose={close}
        open={open}
        title="Terms"
      >
        {TERMS.map((term) => (
          <p key={term}>{term}</p>
        ))}
      </BottomSheet>
    </>
  )
}
