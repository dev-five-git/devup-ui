'use client'

import { Button, useSnackbar } from '@devup-ui/components'

/**
 * **Action**
 * Use `action` for a button that answers the message. The snackbar stays for 8 seconds then, and as long as the pointer or focus is on it.
 */
export default function Action() {
  const { show } = useSnackbar()

  return (
    <Button
      onClick={() =>
        show({
          action: {
            label: 'Undo',
            onClick: () => show({ message: 'The file is back' }),
          },
          message: 'The file is deleted',
        })
      }
    >
      Delete
    </Button>
  )
}
