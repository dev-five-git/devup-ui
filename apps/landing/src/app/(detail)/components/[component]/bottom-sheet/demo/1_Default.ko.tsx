'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>새 소식</Button>
      <BottomSheet aria-label="새 소식" onClose={close} open={open}>
        새 버전이 준비됐습니다. 앱을 다음에 열 때 적용됩니다.
      </BottomSheet>
    </>
  )
}
