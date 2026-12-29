'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Alert() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>보내기</Button>
      <Confirm
        confirmLabel="확인"
        onConfirm={close}
        open={open}
        title="메시지를 보내지 못했습니다"
      >
        인터넷 연결을 확인하고 다시 시도해 주세요.
      </Confirm>
    </>
  )
}
