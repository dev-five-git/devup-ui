'use client'

import { Snackbar } from '@devup-ui/components'

const PRIMARY = 'var(--primary, #634AF8)'
const ON_PRIMARY = 'var(--onPrimary, #FFF)'

/**
 * **Colors**
 * Use the `colors` prop of `Snackbar`, or of `SnackbarProvider` for all it shows. Here they go by the main color of the theme.
 */
export default function Colors() {
  return (
    <Snackbar
      action={{ label: 'Open', onClick: () => {} }}
      colors={{
        action: ON_PRIMARY,
        background: PRIMARY,
        icon: ON_PRIMARY,
        text: ON_PRIMARY,
      }}
    >
      A new version is ready
    </Snackbar>
  )
}
