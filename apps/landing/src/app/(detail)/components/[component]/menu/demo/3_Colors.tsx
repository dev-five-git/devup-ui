'use client'

import { Menu } from '@devup-ui/components'
import { Box } from '@devup-ui/react'
import { useState } from 'react'

/**
 * **Colors**
 * Use the `colors` prop to change the current page (`primary`, `primaryBackground`), what is pressed (`pressed`), badges (`primary20`) and the rest.
 */
export default function Colors() {
  const [current, setCurrent] = useState('/open')

  return (
    <Box maxW="260px">
      <Menu
        aria-label="Issues"
        colors={{
          pressed: '#2CA35340',
          primary: '#2CA353',
          primary20: '#2CA35333',
          primaryBackground: '#2CA3531A',
          primaryFocus: '#8FD3A3',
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
