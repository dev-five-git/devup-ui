'use client'

import { Uploader } from '@devup-ui/components'

export default function Colors() {
  return (
    <Uploader
      aria-label="領収書"
      colors={{
        background: 'light-dark(#F0FAF3, #1C2A20)',
        border: 'light-dark(#BFE3CA, #3C5A45)',
        icon: 'light-dark(#8FD3A3, #4F8A61)',
        primary: '#2CA353',
      }}
      labels={{
        count: (count) => `ファイル ${count}`,
        drop: 'ファイルをドラッグ＆ドロップしてください',
        dropHere: 'ここにドロップしてください',
        pick: 'ファイルを選択',
        remove: (name) => `${name}を削除`,
        upload: 'ファイルをアップロードしてください',
      }}
      multiple
    />
  )
}
