'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const TERMS = Array.from(
  { length: 16 },
  (_, index) =>
    `${index + 1}. 올린 파일은 지울 때까지 보관하고, 지운 뒤에도 30일 동안 보관합니다.`,
)

export default function LongText() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>약관 보기</Button>
      <BottomSheet
        action={{ label: '동의', onClick: close }}
        cancelLabel="닫기"
        onClose={close}
        open={open}
        title="이용약관"
      >
        {TERMS.map((term) => (
          <p key={term}>{term}</p>
        ))}
      </BottomSheet>
    </>
  )
}
