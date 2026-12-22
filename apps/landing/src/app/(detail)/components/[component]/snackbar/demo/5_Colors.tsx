'use client'

import { Snackbar } from '@devup-ui/components'

/**
 * **Colors**
 * Use the `colors` prop of `Snackbar`, or of `SnackbarProvider` for all it shows.
 */
export default function Colors() {
  return (
    <Snackbar
      action={{ label: 'Open', onClick: () => {} }}
      colors={{
        action: '#FFE08A',
        background: '#1F3A5F',
        icon: '#4C8DF6',
      }}
    >
      A new version is ready
    </Snackbar>
  )
}
