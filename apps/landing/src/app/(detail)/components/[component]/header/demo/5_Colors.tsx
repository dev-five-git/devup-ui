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
 * **Colors**
 * Use the `colors` prop to change the current page (`primary`, `active`), the background behind the bar (`background`) and what opens from it (`panelBackground`), and the rest. `opacity` sets how much of the page the background covers, from 80 to 100.
 */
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
