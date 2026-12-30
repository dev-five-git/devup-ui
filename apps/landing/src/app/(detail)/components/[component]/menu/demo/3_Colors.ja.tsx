'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

export default function Colors() {
  const [current, setCurrent] = useState('/open')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="Issue"
        colors={{
          badge: '#1C7A3B',
          hover: '#2CA35314',
          pressed: '#2CA35340',
          primary: 'light-dark(#1C7A3B, #6FD08C)',
          primaryBackground: '#2CA35326',
        }}
        current={current}
        groups={[
          {
            title: 'Issue',
            items: [
              { badge: 12, href: '/open', label: 'オープン' },
              { href: '/closed', label: 'クローズ済み' },
            ],
          },
        ]}
        onNavigate={(href, event) => {
          event.preventDefault()
          setCurrent(href)
        }}
      />
    </Box>
  )
}
