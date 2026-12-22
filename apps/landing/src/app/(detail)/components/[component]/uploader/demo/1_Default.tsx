'use client'

import { Uploader, type UploaderFile } from '@devup-ui/components'
import { useState } from 'react'

/**
 * **Default**
 * Drop files or pick them. The uploader keeps the list and tells what cannot be uploaded; sending the files is up to you. `onAdd` has the files to send, and `progress` of a file shows how far it is.
 */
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
      aria-label="Attachments"
      files={files}
      maxFiles={10}
      maxSize={10 * 1024 * 1024}
      multiple
      onAdd={(added) => added.forEach(({ id }) => send(id, 0))}
      onFilesChange={setFiles}
    />
  )
}
