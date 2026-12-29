'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Size() {
  return (
    <Flex flexDirection="column" gap="16px">
      <Uploader
        accept=".pdf"
        aria-label="契約書"
        hint="pdf · 10MBまで"
        labels={{
          delete: '削除',
          drop: 'ファイルをドラッグ＆ドロップしてください',
          dropHere: 'ここにドロップしてください',
          dropToReplace: 'ここにドロップすると置き換わります',
          pick: 'ファイルを選択',
          replace: '置き換え',
          tooLarge: (maxSize) => `${maxSize}までアップロードできます`,
          upload: 'ファイルをアップロードしてください',
          wrongType: 'アップロードできない形式です',
        }}
        maxSize={10 * 1024 * 1024}
        size="sm"
      />
      <Uploader
        aria-label="カバー画像"
        defaultFiles={[
          {
            id: '1',
            name: 'バナー.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
        ]}
        labels={{
          delete: '削除',
          drop: '画像をドラッグ＆ドロップしてください',
          dropHere: 'ここにドロップしてください',
          dropToReplace: 'ここにドロップすると置き換わります',
          pick: '画像を選択',
          replace: '置き換え',
          upload: '画像をアップロードしてください',
          wrongType: 'アップロードできない形式です',
        }}
        size="sm"
        type="image"
      />
    </Flex>
  )
}
