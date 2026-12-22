'use client'

import { Snackbar } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

/**
 * **Look**
 * `Snackbar` is the look alone, for a place of your own. A long message wraps, and the button stays beside it.
 */
export default function Look() {
  return (
    <VStack gap="10px">
      <Snackbar>Your changes are saved</Snackbar>
      <Snackbar type="error">Your changes could not be saved</Snackbar>
      <Snackbar
        action={{ label: 'Stay signed in', onClick: () => {} }}
        type="warning"
      >
        You have been away for a while, so you will be signed out in a minute
      </Snackbar>
    </VStack>
  )
}
