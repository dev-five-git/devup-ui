'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

const GROUPS = [
  {
    items: [
      { badge: 128, href: '/start', label: 'Getting started' },
      {
        defaultOpen: true,
        items: [
          { href: '/guides/theme', label: 'Theme' },
          {
            href: '/guides/migrate',
            label: 'Moving from another library, one component at a time',
          },
        ],
        label: 'Guides',
      },
      { href: '/releases', label: 'Releases' },
    ],
  },
]

/**
 * **Without icons**
 * Leave out `icon` and `title` for a plain list. `defaultOpen` starts an item unfolded, a long name goes on in the next line, and a `badge` from 100 is `99+`.
 */
export default function WithoutIcons() {
  const [current, setCurrent] = useState('/start')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="Documentation"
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
