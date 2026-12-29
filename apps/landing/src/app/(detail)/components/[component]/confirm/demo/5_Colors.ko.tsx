'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>업데이트</Button>
      <Confirm
        cancelLabel="취소"
        colors={{ backdrop: '#0B2545B3', primary: '#2CA353' }}
        confirmLabel="업데이트"
        icon={null}
        onCancel={close}
        onConfirm={close}
        open={open}
        title="지금 업데이트할까요?"
      >
        1분쯤 걸립니다.
      </Confirm>
    </>
  )
}
