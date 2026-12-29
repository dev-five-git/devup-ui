'use client'

import { Uploader, type UploaderFile } from '@devup-ui/components'
import { useState } from 'react'

export default function Default() {
  const [files, setFiles] = useState<UploaderFile[]>([])

  const send = (id: string, progress: number) => {
    setFiles((current) =>
      current.map((file) =>
        file.id === id
          ? { ...file, progress: progress > 1 ? undefined : progress }
          : file,
      ),
    )
    // Stands in for a request that tells how far it is
    if (progress <= 1) setTimeout(() => send(id, progress + 0.2), 400)
  }

  return (
    <Uploader
      accept=".pdf,.hwp,.txt,.zip"
      aria-label="添付ファイル"
      files={files}
      hint="pdf, hwp, txt, zip · 10MBまで"
      labels={{
        count: (count, max) => `ファイル ${count} / ${max}`,
        drop: 'ファイルをドラッグ＆ドロップしてください',
        dropHere: 'ここにドロップしてください',
        full: (max) => `ファイルを${max}件すべてアップロードしました`,
        fullHint: 'さらにアップロードするには一覧から削除してください',
        pick: 'ファイルを選択',
        remove: (name) => `${name}を削除`,
        tooLarge: (maxSize) => `${maxSize}までアップロードできます`,
        tooMany: (max) => `${max}件までアップロードできます`,
        upload: 'ファイルをアップロードしてください',
        uploading: (percent) =>
          percent === undefined
            ? 'アップロード中'
            : `${percent}% アップロード中`,
        wrongType: 'アップロードできない形式です',
      }}
      maxFiles={10}
      maxSize={10 * 1024 * 1024}
      multiple
      onAdd={(added) => added.forEach(({ id }) => send(id, 0))}
      onFilesChange={setFiles}
    />
  )
}
