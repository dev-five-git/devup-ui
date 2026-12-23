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
  {
    items: [
      { href: '/about/team', label: 'Team' },
      { href: '/about/careers', label: 'Careers' },
    ],
    label: 'About',
  },
]

/**
 * **Default**
 * Set `current` to the `href` of the page the user is on. Items with `items` of their own open under a mouse, a press or keys, and the header stays as the page scrolls. The box around it stands for a screen here, with less room at the sides (`classNames.bar`), and `onNavigate` keeps the links from leaving this page.
 */
export default function Default() {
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
      />
      <Box p="24px">
        <Box bg="light-dark(#F4F4F6, #2A2A32)" borderRadius="10px" h="640px" />
      </Box>
    </Box>
  )
}
