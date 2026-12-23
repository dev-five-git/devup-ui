'use client'

import { Button, Header } from '@devup-ui/components'
import { Box, css } from '@devup-ui/react'
import { useState } from 'react'

const ITEMS = [
  { href: '/docs', label: 'Docs' },
  {
    items: [
      { href: '/products/payments', label: 'Payments' },
      { href: '/products/invoices', label: 'Invoices' },
      { href: '/products/reports', label: 'Reports' },
    ],
    label: 'Products',
  },
]

/**
 * **At the end**
 * Put more after the items with `end`, and leave the theme button out with `themeButton={false}`.
 */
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
        end={<Button variant="primary">Sign in</Button>}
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
