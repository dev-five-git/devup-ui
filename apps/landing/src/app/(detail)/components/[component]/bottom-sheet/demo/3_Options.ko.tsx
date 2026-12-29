'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const SIZES = ['10', '20', '50'].map((value) => ({
  label: `${value}개씩`,
  value,
}))

export default function Options() {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState('20')

  return (
    <>
      <Button onClick={() => setOpen(true)}>{size}개씩 보기</Button>
      <BottomSheet
        onClose={() => setOpen(false)}
        onSelect={(value) => {
          setSize(value)
          setOpen(false)
        }}
        open={open}
        options={SIZES}
        title="한 쪽에 볼 개수"
        value={size}
      />
    </>
  )
}
