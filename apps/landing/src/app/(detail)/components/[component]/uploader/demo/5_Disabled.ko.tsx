'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Disabled() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        accept=".pdf"
        aria-label="계약서"
        disabled
        hint="pdf · 10MB까지"
        labels={{
          drop: '파일을 끌어다 놓아 주세요',
          pick: '파일 고르기',
          upload: '파일을 올려 주세요',
        }}
        maxSize={10 * 1024 * 1024}
      />
      <Uploader
        aria-label="서명"
        defaultFiles={[{ id: '1', name: '서명.webp', src: '/top-banner.webp' }]}
        disabled
        labels={{
          count: (count) => `이미지 ${count}`,
          drop: '이미지를 끌어다 놓아 주세요',
          pick: '이미지 고르기',
          remove: (name) => `${name} 지우기`,
          upload: '이미지를 올려 주세요',
        }}
        multiple
        type="image"
      />
    </Flex>
  )
}
