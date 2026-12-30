'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

const GROUPS = [
  {
    items: [
      { badge: 128, href: '/start', label: 'はじめに' },
      {
        defaultOpen: true,
        items: [
          { href: '/guides/theme', label: 'テーマ' },
          {
            href: '/guides/migrate',
            label: 'ほかのライブラリからコンポーネントを1つずつ移行する方法',
          },
        ],
        label: 'ガイド',
      },
      { href: '/releases', label: 'アップデート情報' },
    ],
  },
]

export default function WithoutIcons() {
  const [current, setCurrent] = useState('/start')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="ドキュメント"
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
