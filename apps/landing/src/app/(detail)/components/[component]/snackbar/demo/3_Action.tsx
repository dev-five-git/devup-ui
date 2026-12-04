'use client'

import { Button, Snackbar } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Action**
 * Put a short action such as Undo in `action`, and add a close button with `showClose`. Use `duration={null}` to keep the snackbar open until it is closed; `Escape` inside it calls `onClose` too.
 */
export default function Action() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete message</Button>
      <Snackbar
        action={
          <Box
            as="button"
            bg="transparent"
            border="none"
            color="inherit"
            cursor="pointer"
            font="inherit"
            onClick={() => setOpen(false)}
            p="0"
            type="button"
          >
            Undo
          </Box>
        }
        duration={null}
        message="Message deleted"
        onClose={() => setOpen(false)}
        open={open}
        showClose
      />
    </>
  )
}
