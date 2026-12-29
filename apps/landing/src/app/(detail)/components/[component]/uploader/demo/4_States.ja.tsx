'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function States() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        aria-label="ドキュメント"
        defaultFiles={[
          {
            href: '/og-image.png',
            id: '1',
            name: 'イベント案内.png',
            size: 1258291,
          },
          { id: '2', name: '議事録.pdf', progress: 0.64 },
          { id: '3', name: '契約書.pdf', progress: 'unknown' },
          {
            id: '4',
            name: '名前が長くて1行に収まりきらないレポートの最終修正版.pdf',
            size: 96 * 1024,
          },
          { error: '接続が切れました', id: '5', name: '申請書.hwp' },
        ]}
        labels={{
          count: (count, max) => `ファイル ${count} / ${max}`,
          download: (name) => `${name}をダウンロード`,
          drop: 'ファイルをドラッグ＆ドロップしてください',
          dropHere: 'ここにドロップしてください',
          full: (max) => `ファイルを${max}件すべてアップロードしました`,
          fullHint: 'さらにアップロードするには一覧から削除してください',
          pick: 'ファイルを選択',
          remove: (name) => `${name}を削除`,
          tooMany: (max) => `${max}件までアップロードできます`,
          upload: 'ファイルをアップロードしてください',
          uploading: (percent) =>
            percent === undefined
              ? 'アップロード中'
              : `${percent}% アップロード中`,
        }}
        maxFiles={10}
        multiple
      />
      <Uploader
        aria-label="画像"
        defaultFiles={[
          {
            id: '1',
            name: 'イベント写真.png',
            progress: 0.64,
            src: '/og-image.png',
          },
          {
            id: '2',
            name: 'バナー.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
          { error: '接続が切れました', id: '3', name: '店舗.jpg' },
        ]}
        labels={{
          count: (count, max) => `画像 ${count} / ${max}`,
          drop: '画像をドラッグ＆ドロップしてください',
          dropHere: 'ここにドロップしてください',
          full: (max) => `画像を${max}件すべてアップロードしました`,
          fullHint: 'さらにアップロードするには一覧から削除してください',
          pick: '画像を選択',
          remove: (name) => `${name}を削除`,
          tooMany: (max) => `${max}件までアップロードできます`,
          upload: '画像をアップロードしてください',
          uploading: (percent) =>
            percent === undefined
              ? 'アップロード中'
              : `${percent}% アップロード中`,
          wrongType: 'アップロードできない形式です',
        }}
        maxFiles={10}
        multiple
        type="image"
      />
    </Flex>
  )
}
