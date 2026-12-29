'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 12 },
  (_, index) =>
    `${index + 1}. アップロードされたファイルは削除されるまで保管し、削除後も30日間保管します。`,
).join('\n\n')

export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>規約を見る</Button>
      <Confirm
        cancelLabel="キャンセル"
        confirmLabel="同意する"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="規約に同意しますか？"
      >
        {TERMS}
      </Confirm>
    </>
  )
}
