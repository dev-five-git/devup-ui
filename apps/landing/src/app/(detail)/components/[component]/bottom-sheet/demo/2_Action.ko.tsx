'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Action() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>알림</Button>
      <BottomSheet
        action={{ label: '알림 켜기', onClick: close }}
        aria-label="알림"
        cancelLabel="나중에"
        onClose={close}
        open={open}
      >
        주문이 도착하면 바로 알려 드립니다. 설정에서 언제든지 끌 수 있습니다.
      </BottomSheet>
    </>
  )
}
