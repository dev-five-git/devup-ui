'use client'

import { Header } from '@devup-ui/components'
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
      border="1px solid $border"
      h="300px"
      isolation="isolate"
      overflowY="auto"
    >
      <Header
        classNames={{ bar: css({ px: '10px' }) }}
        current={current}
        end={
          <Box
            as="button"
            bg="$primary"
            border="none"
            borderRadius="8px"
            color="#FFF"
            cursor="pointer"
            px="16px"
            py="8px"
            type="button"
            typography="buttonS"
          >
            Sign in
          </Box>
        }
        items={ITEMS}
        logo={<b>Devfive</b>}
        onNavigate={(href, event) => {
          event.preventDefault()
          setCurrent(href)
        }}
        themeButton={false}
      />
    </Box>
  )
}
