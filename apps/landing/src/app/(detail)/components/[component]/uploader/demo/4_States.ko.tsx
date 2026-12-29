'use client'

import { Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function States() {
  return (
    <Flex flexDirection="column" gap="30px">
      <Uploader
        aria-label="문서"
        defaultFiles={[
          {
            href: '/og-image.png',
            id: '1',
            name: '행사 안내.png',
            size: 1258291,
          },
          { id: '2', name: '회의록.pdf', progress: 0.64 },
          { id: '3', name: '계약서.pdf', progress: 'unknown' },
          {
            id: '4',
            name: '이름이 길어서 한 줄에 다 보이지 않는 보고서 최종 수정본.pdf',
            size: 96 * 1024,
          },
          { error: '연결이 끊겼습니다', id: '5', name: '신청서.hwp' },
        ]}
        labels={{
          count: (count, max) => `파일 ${count} / ${max}`,
          download: (name) => `${name} 내려받기`,
          drop: '파일을 끌어다 놓아 주세요',
          dropHere: '여기에 놓아 주세요',
          full: (max) => `파일을 ${max}개 모두 올렸습니다`,
          fullHint: '더 올리려면 목록에서 지워 주세요',
          pick: '파일 고르기',
          remove: (name) => `${name} 지우기`,
          tooMany: (max) => `${max}개까지 올릴 수 있습니다`,
          upload: '파일을 올려 주세요',
          uploading: (percent) =>
            percent === undefined ? '올리는 중' : `${percent}% 올리는 중`,
        }}
        maxFiles={10}
        multiple
      />
      <Uploader
        aria-label="이미지"
        defaultFiles={[
          {
            id: '1',
            name: '행사 사진.png',
            progress: 0.64,
            src: '/og-image.png',
          },
          {
            id: '2',
            name: '배너.webp',
            size: 820 * 1024,
            src: '/top-banner.webp',
          },
          { error: '연결이 끊겼습니다', id: '3', name: '매장.jpg' },
        ]}
        labels={{
          count: (count, max) => `이미지 ${count} / ${max}`,
          drop: '이미지를 끌어다 놓아 주세요',
          dropHere: '여기에 놓아 주세요',
          full: (max) => `이미지를 ${max}개 모두 올렸습니다`,
          fullHint: '더 올리려면 목록에서 지워 주세요',
          pick: '이미지 고르기',
          remove: (name) => `${name} 지우기`,
          tooMany: (max) => `${max}개까지 올릴 수 있습니다`,
          upload: '이미지를 올려 주세요',
          uploading: (percent) =>
            percent === undefined ? '올리는 중' : `${percent}% 올리는 중`,
          wrongType: '올릴 수 없는 형식입니다',
        }}
        maxFiles={10}
        multiple
        type="image"
      />
    </Flex>
  )
}
