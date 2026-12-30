'use client'

import { BottomSheet, Button } from '@devup-ui/components'
import { useState } from 'react'

export default function Action() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <>
      <Button onClick={() => setOpen(true)}>通知</Button>
      <BottomSheet
        action={{ label: '通知をオンにする', onClick: close }}
        aria-label="通知"
        cancelLabel="あとで"
        onClose={close}
        open={open}
      >
        ご注文の商品が届いたらすぐにお知らせします。設定からいつでもオフにできます。
      </BottomSheet>
    </>
  )
}
