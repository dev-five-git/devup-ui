import { Box } from '@devup-ui/react'
import { useEffect, useRef } from 'react'

import type { UploaderFile } from './useFiles'

/** The picture of a file, in all of the box it is in */
export function Picture({
  file,
  src,
  onMissing,
}: Pick<UploaderFile, 'file' | 'src'> & {
  /** Called where the browser cannot draw it */
  onMissing: () => void
}) {
  const pictureRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    if (src || !file || !pictureRef.current) return
    const url = URL.createObjectURL(file)
    pictureRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file, src])

  return (
    <Box
      ref={pictureRef}
      alt=""
      as="img"
      boxSize="100%"
      display="block"
      objectFit="cover"
      onError={onMissing}
      src={src}
      styleOrder={1}
    />
  )
}
