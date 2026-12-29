'use client'

import { Uploader } from '@devup-ui/components'

export default function Image() {
  return (
    <Uploader
      accept=".jpg,.jpeg,.png,.webp,.svg"
      aria-label="사진"
      defaultFiles={[
        {
          id: '1',
          name: '배너.webp',
          size: 820 * 1024,
          src: '/top-banner.webp',
        },
        {
          id: '2',
          name: '공유 이미지.png',
          size: 96 * 1024,
          src: '/og-image.png',
        },
      ]}
      hint="jpg, jpeg, png, webp, svg · 5MB까지"
      labels={{
        count: (count, max) => `이미지 ${count} / ${max}`,
        drop: '이미지를 끌어다 놓아 주세요',
        dropHere: '여기에 놓아 주세요',
        full: (max) => `이미지를 ${max}개 모두 올렸습니다`,
        fullHint: '더 올리려면 목록에서 지워 주세요',
        pick: '이미지 고르기',
        remove: (name) => `${name} 지우기`,
        tooLarge: (maxSize) => `${maxSize}까지 올릴 수 있습니다`,
        tooMany: (max) => `${max}개까지 올릴 수 있습니다`,
        upload: '이미지를 올려 주세요',
        wrongType: '올릴 수 없는 형식입니다',
      }}
      maxFiles={5}
      maxSize={5 * 1024 * 1024}
      multiple
      type="image"
    />
  )
}
