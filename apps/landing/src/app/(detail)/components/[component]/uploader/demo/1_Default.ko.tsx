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
      aria-label="첨부 파일"
      files={files}
      hint="pdf, hwp, txt, zip · 10MB까지"
      labels={{
        count: (count, max) => `파일 ${count} / ${max}`,
        drop: '파일을 끌어다 놓아 주세요',
        dropHere: '여기에 놓아 주세요',
        full: (max) => `파일을 ${max}개 모두 올렸습니다`,
        fullHint: '더 올리려면 목록에서 지워 주세요',
        pick: '파일 고르기',
        remove: (name) => `${name} 지우기`,
        tooLarge: (maxSize) => `${maxSize}까지 올릴 수 있습니다`,
        tooMany: (max) => `${max}개까지 올릴 수 있습니다`,
        upload: '파일을 올려 주세요',
        uploading: (percent) =>
          percent === undefined ? '올리는 중' : `${percent}% 올리는 중`,
        wrongType: '올릴 수 없는 형식입니다',
      }}
      maxFiles={10}
      maxSize={10 * 1024 * 1024}
      multiple
      onAdd={(added) => added.forEach(({ id }) => send(id, 0))}
      onFilesChange={setFiles}
    />
  )
}
