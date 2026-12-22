'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

const SIZES = ['10', '20', '50'].map((value) => ({
  label: `${value} per page`,
  value,
}))

/**
 * **Options**
 * Use `options` for things to pick one of, and `value` for the one picked now, which focus starts on. `onSelect` does not close the sheet by itself.
 */
export default function Options() {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState('20')

  return (
    <>
      <Button onClick={() => setOpen(true)}>Show {size}</Button>
      <BottomSheet
        onClose={() => setOpen(false)}
        onSelect={(value) => {
          setSize(value)
          setOpen(false)
        }}
        open={open}
        options={SIZES}
        title="Items per page"
        value={size}
      />
    </>
  )
}
