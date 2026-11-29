'use client'

import { Button, Confirm } from '@devup-ui/components'
import { Text, VStack } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Danger**
 * Use `danger` for a destructive action, and name the buttons after what they do with `confirmText` and `cancelText`.
 */
export default function Danger() {
  const [open, setOpen] = useState(false)
  const [deleted, setDeleted] = useState(false)

  return (
    <VStack alignItems="flex-start" gap="8px">
      <Button danger disabled={deleted} onClick={() => setOpen(true)}>
        Delete project
      </Button>
      {deleted && (
        <Text color="$caption" typography="caption">
          The project was deleted.
        </Text>
      )}
      <Confirm
        cancelText="Keep project"
        confirmText="Delete"
        danger
        description="The project and its files will be deleted for good."
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setDeleted(true)
          setOpen(false)
        }}
        open={open}
        title="Delete this project?"
      />
    </VStack>
  )
}
