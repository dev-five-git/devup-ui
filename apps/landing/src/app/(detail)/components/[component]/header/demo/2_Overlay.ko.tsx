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
      { href: '/products/reports', label: '보고서' },
    ],
    label: '제품',
  },
  {
    items: [
      { href: '/about/team', label: '팀 소개' },
      { href: '/about/careers', label: '채용' },
    ],
    label: '소개',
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
