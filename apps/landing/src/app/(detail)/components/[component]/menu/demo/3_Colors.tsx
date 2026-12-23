'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the current page (`primary`, `primaryBackground`), what is under the mouse and pressed (`hover`, `pressed`), badges (`badge`) and the rest.
 */
export default function Colors() {
  const [current, setCurrent] = useState('/open')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="Issues"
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
            title: 'Issues',
            items: [
              { badge: 12, href: '/open', label: 'Open' },
              { href: '/closed', label: 'Closed' },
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
