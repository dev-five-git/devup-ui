'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Default() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>削除</Button>
      <Confirm
        cancelLabel="キャンセル"
        confirmLabel="削除"
        danger
        onCancel={close}
        onConfirm={close}
        open={open}
        title="ファイルを削除しますか？"
      >
        削除したファイルは元に戻せません。
      </Confirm>
    </>
  )
}
