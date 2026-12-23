'use client'

import { Header } from '@devup-ui/components'
import { Box, css } from '@devup-ui/react'
import { useState } from 'react'

const ITEMS = [
  { href: '/docs', label: 'Documentation' },
  {
    items: [
      { href: '/products/payments', label: 'Payments' },
      { href: '/products/invoices', label: 'Invoices' },
      {
        href: '/products/reports',
        label: 'Reports for accountants, by month and by country',
      },
    ],
    label: 'Products',
  },
  {
    items: [
      { href: '/solutions/shops', label: 'Shops' },
      { href: '/solutions/schools', label: 'Schools' },
    ],
    label: 'Solutions',
  },
  { href: '/customers', label: 'Customer stories' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/community', label: 'Community' },
  {
    items: [
      { href: '/company/team', label: 'Team' },
      { href: '/company/careers', label: 'Careers' },
    ],
    label: 'Company',
  },
]

/**
 * **Many items**
 * Items that do not fit beside the logo and what is at the end go to a panel, as on a screen narrower than 1280px. In the panel one item unfolds at a time.
 */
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
