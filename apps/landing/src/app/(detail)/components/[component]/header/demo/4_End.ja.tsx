'use client'

import { Button, Header } from '@devup-ui/components'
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
        end={<Button variant="primary">ログイン</Button>}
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
