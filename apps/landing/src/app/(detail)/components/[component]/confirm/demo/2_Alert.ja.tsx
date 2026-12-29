'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Alert() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>送信</Button>
      <Confirm
        confirmLabel="確認"
        onConfirm={close}
        open={open}
        title="メッセージを送信できませんでした"
      >
        インターネット接続を確認して、もう一度お試しください。
      </Confirm>
    </>
  )
}
