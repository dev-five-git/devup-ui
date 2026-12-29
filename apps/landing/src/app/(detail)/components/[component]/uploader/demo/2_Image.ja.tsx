'use client'

import { Uploader } from '@devup-ui/components'

export default function Image() {
  return (
    <Uploader
      accept=".jpg,.jpeg,.png,.webp,.svg"
      aria-label="写真"
      defaultFiles={[
        {
          id: '1',
          name: 'バナー.webp',
          size: 820 * 1024,
          src: '/top-banner.webp',
        },
        {
          id: '2',
          name: '共有画像.png',
          size: 96 * 1024,
          src: '/og-image.png',
        },
      ]}
      hint="jpg, jpeg, png, webp, svg · 5MBまで"
      labels={{
        count: (count, max) => `画像 ${count} / ${max}`,
        drop: '画像をドラッグ＆ドロップしてください',
        dropHere: 'ここにドロップしてください',
        full: (max) => `画像を${max}件すべてアップロードしました`,
        fullHint: 'さらにアップロードするには一覧から削除してください',
        pick: '画像を選択',
        remove: (name) => `${name}を削除`,
        tooLarge: (maxSize) => `${maxSize}までアップロードできます`,
        tooMany: (max) => `${max}件までアップロードできます`,
        upload: '画像をアップロードしてください',
        wrongType: 'アップロードできない形式です',
      }}
      maxFiles={5}
      maxSize={5 * 1024 * 1024}
      multiple
      type="image"
    />
  )
}
