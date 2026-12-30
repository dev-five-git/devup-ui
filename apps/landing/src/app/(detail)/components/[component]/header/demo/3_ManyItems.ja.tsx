'use client'

import { Header } from '@devup-ui/components'
import { Box, css } from '@devup-ui/react'
import { useState } from 'react'

const ITEMS = [
  { href: '/docs', label: 'ドキュメント' },
  {
    items: [
      { href: '/products/payments', label: '決済' },
      { href: '/products/invoices', label: '請求書' },
      {
        href: '/products/reports',
        label: '経理担当者向けの月別・国別レポート',
      },
    ],
    label: '製品',
  },
  {
    items: [
      { href: '/solutions/shops', label: 'ネットショップ' },
      { href: '/solutions/schools', label: '学校' },
    ],
    label: 'ソリューション',
  },
  { href: '/customers', label: '導入事例' },
  { href: '/pricing', label: '料金' },
  { href: '/community', label: 'コミュニティ' },
  {
    items: [
      { href: '/company/team', label: 'チーム紹介' },
      { href: '/company/careers', label: '採用情報' },
    ],
    label: '会社情報',
  },
]

export default function ManyItems() {
  const [current, setCurrent] = useState('/products/invoices')

  return (
    <Box
      border="1px solid light-dark(#E6E6E9, #43434C)"
      h="160px"
      isolation="isolate"
      overflowY="auto"
    >
      <Header
        classNames={{ bar: css({ px: '16px' }) }}
        current={current}
        items={ITEMS}
        logo={
          <Box as="b" fontSize="20px" fontWeight="600" lineHeight="28px">
            Devfive
          </Box>
        }
        onNavigate={(href, event) => {
          event.preventDefault()
          setCurrent(href)
        }}
      />
      <Box h="240px" />
    </Box>
  )
}
