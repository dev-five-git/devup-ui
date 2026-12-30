'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const SIZES = ['10', '20', '50'].map((value) => ({
  label: `${value}件ずつ`,
  value,
}))

export default function Options() {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState('20')

  return (
    <>
      <Button onClick={() => setOpen(true)}>{size}件ずつ表示</Button>
      <BottomSheet
        onClose={() => setOpen(false)}
        onSelect={(value) => {
          setSize(value)
          setOpen(false)
        }}
        open={open}
        options={SIZES}
        title="1ページの表示件数"
        value={size}
      />
    </>
  )
}
