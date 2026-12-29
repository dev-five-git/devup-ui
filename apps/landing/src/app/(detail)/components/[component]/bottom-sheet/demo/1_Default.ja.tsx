'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>新着情報</Button>
      <BottomSheet aria-label="新着情報" onClose={close} open={open}>
        新しいバージョンの準備ができました。次にアプリを開いたときに適用されます。
      </BottomSheet>
    </>
  )
}
