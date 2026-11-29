'use client'

import { Button, Snackbar } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Variant**
 * `variant="success"` and `variant="error"` add an icon. An error snackbar is an `alert`, which screen readers announce at once.
 */
export default function Variant() {
  const [variant, setVariant] = useState<'success' | 'error' | null>(null)

  return (
    <>
      <Flex gap="8px">
        <Button onClick={() => setVariant('success')}>Success</Button>
        <Button danger onClick={() => setVariant('error')}>
          Error
        </Button>
      </Flex>
      <Snackbar
        message={
          variant === 'error' ? 'Could not upload the file' : 'File uploaded'
        }
        onClose={() => setVariant(null)}
        open={variant !== null}
        variant={variant ?? 'success'}
      />
    </>
  )
}
