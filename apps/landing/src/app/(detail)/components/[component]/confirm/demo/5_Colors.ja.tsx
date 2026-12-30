'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Colors() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>アップデート</Button>
      <Confirm
        cancelLabel="キャンセル"
        colors={{ backdrop: '#0B2545B3', primary: '#2CA353' }}
        confirmLabel="アップデート"
        icon={null}
        onCancel={close}
        onConfirm={close}
        open={open}
        title="今すぐアップデートしますか？"
      >
        1分ほどかかります。
      </Confirm>
    </>
  )
}
