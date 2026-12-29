'use client'

import { Uploader } from '@devup-ui/components'

export default function Colors() {
  return (
    <Uploader
      aria-label="영수증"
      colors={{
        background: 'light-dark(#F0FAF3, #1C2A20)',
        border: 'light-dark(#BFE3CA, #3C5A45)',
        icon: 'light-dark(#8FD3A3, #4F8A61)',
        primary: '#2CA353',
      }}
      labels={{
        count: (count) => `파일 ${count}`,
        drop: '파일을 끌어다 놓아 주세요',
        dropHere: '여기에 놓아 주세요',
        pick: '파일 고르기',
        remove: (name) => `${name} 지우기`,
        upload: '파일을 올려 주세요',
      }}
      multiple
    />
  )
}
