'use client'

import { Button, Confirm } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 12 },
  (_, index) =>
    `${index + 1}. 올린 파일은 지울 때까지 보관하고, 지운 뒤에도 30일 동안 보관합니다.`,
).join('\n\n')

export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>약관 보기</Button>
      <Confirm
        cancelLabel="취소"
        confirmLabel="동의"
        onCancel={close}
        onConfirm={close}
        open={open}
        title="약관에 동의할까요?"
      >
        {TERMS}
      </Confirm>
    </>
  )
}
