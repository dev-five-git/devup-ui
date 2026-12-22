'use client'

import { Button, useSnackbar } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **Default**
 * Put one `SnackbarProvider` around the app and show snackbars with `show` of `useSnackbar`. They stack at the bottom of the screen, five at most, and go after 4 seconds.
 */
export default function Default() {
  const { show } = useSnackbar()

  return (
    <Flex flexWrap="wrap" gap="10px">
      <Button onClick={() => show({ message: 'Your changes are saved' })}>
        Success
      </Button>
      <Button
        onClick={() =>
          show({ message: 'Your changes could not be saved', type: 'error' })
        }
      >
        Error
      </Button>
      <Button
        onClick={() =>
          show({ message: 'You have been away for a while', type: 'warning' })
        }
      >
        Warning
      </Button>
    </Flex>
  )
}
