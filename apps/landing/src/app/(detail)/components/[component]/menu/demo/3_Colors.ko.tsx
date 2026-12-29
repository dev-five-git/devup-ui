'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

export default function Colors() {
  const [current, setCurrent] = useState('/open')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="이슈"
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
            title: '이슈',
            items: [
              { badge: 12, href: '/open', label: '열림' },
              { href: '/closed', label: '닫힘' },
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
