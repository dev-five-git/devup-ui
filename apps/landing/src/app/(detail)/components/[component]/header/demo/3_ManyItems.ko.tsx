'use client'

import { Header } from '@devup-ui/components'
import { Box, css } from '@devup-ui/react'
import { useState } from 'react'

const ITEMS = [
  { href: '/docs', label: '문서' },
  {
    items: [
      { href: '/products/payments', label: '결제' },
      { href: '/products/invoices', label: '청구서' },
      {
        href: '/products/reports',
        label: '회계 담당자를 위한 월별·국가별 보고서',
      },
    ],
    label: '제품',
  },
  {
    items: [
      { href: '/solutions/shops', label: '쇼핑몰' },
      { href: '/solutions/schools', label: '학교' },
    ],
    label: '솔루션',
  },
  { href: '/customers', label: '고객 사례' },
  { href: '/pricing', label: '요금' },
  { href: '/community', label: '커뮤니티' },
  {
    items: [
      { href: '/company/team', label: '팀 소개' },
      { href: '/company/careers', label: '채용' },
    ],
    label: '회사',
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
