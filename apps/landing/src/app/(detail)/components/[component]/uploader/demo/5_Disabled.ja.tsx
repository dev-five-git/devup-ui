'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        accept=".pdf"
        aria-label="契約書"
        disabled
        hint="pdf · 10MBまで"
        labels={{
          drop: 'ファイルをドラッグ＆ドロップしてください',
          pick: 'ファイルを選択',
          upload: 'ファイルをアップロードしてください',
        }}
        maxSize={10 * 1024 * 1024}
      />
      <Uploader
        aria-label="署名"
        defaultFiles={[{ id: '1', name: '署名.webp', src: '/top-banner.webp' }]}
        disabled
        labels={{
          count: (count) => `画像 ${count}`,
          drop: '画像をドラッグ＆ドロップしてください',
          pick: '画像を選択',
          remove: (name) => `${name}を削除`,
          upload: '画像をアップロードしてください',
        }}
        multiple
        type="image"
      />
    </Flex>
  )
}
