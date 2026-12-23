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
 * **Over the first screen**
 * With `overlay` the page starts under the header, which is white and has no background until the page scrolls or an item opens. For a logo that is a picture, `overlayLogo` takes a white one.
 */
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
