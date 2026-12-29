'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>공유</Button>
      <BottomSheet
        action={{ label: '링크 복사', onClick: close }}
        aria-label="공유"
        colors={{
          backdrop: '#0B2545B3',
          handle: '#2CA353',
          primary: '#2CA353',
        }}
        onClose={close}
        open={open}
      >
        링크가 있으면 누구나 이 페이지를 볼 수 있습니다.
      </BottomSheet>
    </>
  )
}
