'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

export default function Labels() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>ページを離れる</Button>
      <Confirm
        cancelLabel="編集を続ける"
        confirmLabel="保存せずに離れる"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="このページを離れますか？"
      >
        変更内容はまだ保存されていません。
      </Confirm>
    </>
  )
}
