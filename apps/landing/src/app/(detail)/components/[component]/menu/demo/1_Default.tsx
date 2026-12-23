'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

function Icon({ path }: { path: string }) {
  return (
    <svg fill="none" height="16" viewBox="0 0 24 24" width="16">
      <path
        d={path}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.25"
      />
    </svg>
  )
}

const GROUPS = [
  {
    title: 'Shop',
    items: [
      {
        badge: 3,
        href: '/messages',
        icon: <Icon path="M4 5.5h16v11h-9l-4 3v-3H4z" />,
        label: 'Messages',
      },
      {
        icon: <Icon path="M5 8h14l-1 11.5H6zM9 10.5V7a3 3 0 0 1 6 0v3.5" />,
        items: [
          { href: '/orders/new', label: 'New orders' },
          { href: '/orders/shipped', label: 'Shipped' },
          { href: '/orders/returns', label: 'Returns' },
        ],
        label: 'Orders',
      },
      {
        icon: <Icon path="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />,
        items: [
          { href: '/products/stock', label: 'Stock' },
          { href: '/products/prices', label: 'Prices' },
        ],
        label: 'Products',
      },
    ],
  },
  {
    title: 'Account',
    items: [
      {
        href: '/profile',
        icon: (
          <Icon path="M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M5 19.5a7 7 0 0 1 14 0" />
        ),
        label: 'Profile',
      },
    ],
  },
]

/**
 * **Default**
 * Set `current` to the `href` of the page the user is on. Items with `items` of their own unfold, and the one with the current page starts unfolded. `onNavigate` is only here to keep the links from leaving this page.
 */
export default function Default() {
  const [current, setCurrent] = useState('/orders/new')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="Shop"
        current={current}
        groups={GROUPS}
        onNavigate={(href, event) => {
          event.preventDefault()
          setCurrent(href)
        }}
      />
    </Box>
  )
}
