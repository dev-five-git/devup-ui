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

export default function Colors() {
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
        colors={{
          active: '#2CA35333',
          background: 'light-dark(#F1FAF4, #0F1F15)',
          panelBackground: 'light-dark(#F1FAF4, #16281C)',
          primary: 'light-dark(#1F7A3D, #6FD08F)',
          primaryBackground: '#2CA3531A',
          primaryFocus: '#8FD3A3',
        }}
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
        opacity={95}
      />
      <Box p="24px">
        <Box bg="light-dark(#F4F4F6, #2A2A32)" borderRadius="10px" h="640px" />
      </Box>
    </Box>
  )
}
