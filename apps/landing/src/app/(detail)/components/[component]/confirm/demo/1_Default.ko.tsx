'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>지우기</Button>
      <Confirm
        cancelLabel="취소"
        confirmLabel="지우기"
        danger
        onCancel={close}
        onConfirm={close}
        open={open}
        title="파일을 지울까요?"
      >
        지운 파일은 되돌릴 수 없습니다.
      </Confirm>
    </>
  )
}
