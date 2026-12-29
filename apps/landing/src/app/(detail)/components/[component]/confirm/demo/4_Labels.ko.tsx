'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Labels() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>나가기</Button>
      <Confirm
        cancelLabel="계속 쓰기"
        confirmLabel="저장하지 않고 나가기"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="이 페이지에서 나갈까요?"
      >
        바뀐 내용이 아직 저장되지 않았습니다.
      </Confirm>
    </>
  )
}
