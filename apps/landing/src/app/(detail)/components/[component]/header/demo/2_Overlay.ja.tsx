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
      { href: '/products/reports', label: 'レポート' },
    ],
    label: '製品',
  },
  {
    items: [
      { href: '/about/team', label: 'チーム紹介' },
      { href: '/about/careers', label: '採用情報' },
    ],
    label: '当社について',
  },
]

export default function Overlay() {
  const [current, setCurrent] = useState('/products/invoices')

  return (
    <Box
      border="1px solid light-dark(#E6E6E9, #43434C)"
      h="360px"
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
        overlay
      />
      <Box
        bg="linear-gradient(160deg, #272331, #674DC7 60%, #C08BD6)"
        h="420px"
      />
      <Box h="420px" />
    </Box>
  )
}
