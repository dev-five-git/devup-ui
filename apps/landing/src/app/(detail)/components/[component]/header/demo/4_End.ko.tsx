'use client'

import { Button, Header } from '@devup-ui/components'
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
]

export default function End() {
  const [current, setCurrent] = useState('/products/invoices')

  return (
    <Box
      border="1px solid light-dark(#E6E6E9, #43434C)"
      h="300px"
      isolation="isolate"
      overflowY="auto"
    >
      <Header
        classNames={{ bar: css({ px: '16px' }) }}
        current={current}
        end={<Button variant="primary">로그인</Button>}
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
        themeButton={false}
      />
    </Box>
  )
}
