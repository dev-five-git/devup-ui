'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 16 },
  (_, index) =>
    `${index + 1}. アップロードされたファイルは削除されるまで保管し、削除後も30日間保管します。`,
)

export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>規約を見る</Button>
      <BottomSheet
        action={{ label: '同意する', onClick: close }}
        cancelLabel="閉じる"
        onClose={close}
        open={open}
        title="利用規約"
      >
        {TERMS.map((term) => (
          <p key={term}>{term}</p>
        ))}
      </BottomSheet>
    </>
  )
}
