'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>共有</Button>
      <BottomSheet
        action={{ label: 'リンクをコピー', onClick: close }}
        aria-label="共有"
        colors={{
          backdrop: '#0B2545B3',
          handle: '#2CA353',
          primary: '#2CA353',
        }}
        onClose={close}
        open={open}
      >
        リンクを知っている人は誰でもこのページを閲覧できます。
      </BottomSheet>
    </>
  )
}
