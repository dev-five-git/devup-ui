'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

const GROUPS = [
  {
    items: [
      { badge: 128, href: '/start', label: '시작하기' },
      {
        defaultOpen: true,
        items: [
          { href: '/guides/theme', label: '테마' },
          {
            href: '/guides/migrate',
            label: '다른 라이브러리에서 컴포넌트를 하나씩 옮겨 오는 방법',
          },
        ],
        label: '가이드',
      },
      { href: '/releases', label: '업데이트 소식' },
    ],
  },
]

export default function WithoutIcons() {
  const [current, setCurrent] = useState('/start')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="문서"
        current={current}
        groups={GROUPS}
        onNavigate={(href, event) => {
          event.preventDefault()
          setCurrent(href)
        }}
      />
    </Box>
  )
}
