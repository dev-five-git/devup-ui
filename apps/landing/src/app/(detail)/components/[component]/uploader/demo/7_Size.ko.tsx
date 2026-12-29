'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Size() {
  return (
    <Flex flexDirection="column" gap="16px">
      <Uploader
        accept=".pdf"
        aria-label="계약서"
        hint="pdf · 10MB까지"
        labels={{
          delete: '지우기',
          drop: '파일을 끌어다 놓아 주세요',
          dropHere: '여기에 놓아 주세요',
          dropToReplace: '여기에 놓으면 바뀝니다',
          pick: '파일 고르기',
          replace: '바꾸기',
          tooLarge: (maxSize) => `${maxSize}까지 올릴 수 있습니다`,
          upload: '파일을 올려 주세요',
          wrongType: '올릴 수 없는 형식입니다',
        }}
        maxSize={10 * 1024 * 1024}
        size="sm"
      />
      <Uploader
        aria-label="표지 이미지"
        defaultFiles={[
          {
            id: '1',
            name: '배너.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
        ]}
        labels={{
          delete: '지우기',
          drop: '이미지를 끌어다 놓아 주세요',
          dropHere: '여기에 놓아 주세요',
          dropToReplace: '여기에 놓으면 바뀝니다',
          pick: '이미지 고르기',
          replace: '바꾸기',
          upload: '이미지를 올려 주세요',
          wrongType: '올릴 수 없는 형식입니다',
        }}
        size="sm"
        type="image"
      />
    </Flex>
  )
}
