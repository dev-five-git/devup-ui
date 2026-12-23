'use client'

import { Footer } from '@devup-ui/components'
import { Box } from '@devup-ui/react'

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

/**
 * **On a wide screen**
 * The same footer 1280px wide. Scroll it sideways to see the rest. It goes by its own width, and not by that of the screen.
 */
export default function Wide() {
  return (
    <Box overflowX="auto">
      <Box w="1280px">
        <Footer
          contact={{
            email: 'contact@devfive.kr',
            hours: '09:00 ~ 18:00',
            note: 'Closed on weekends and holidays',
            tel: '010-1234-5678',
            title: 'Customer center',
          }}
          copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
          links={[
            { href: '/privacy', label: 'Privacy policy' },
            { href: '/terms', label: 'Terms of use' },
            { href: '/copyright', label: 'Copyright policy' },
            { href: '/accessibility', label: 'Accessibility' },
            { href: '/map', label: 'Site map' },
            { href: '/directions', label: 'Directions' },
          ]}
          linksDivider="line"
          logo={
            <strong
              style={{ fontSize: 20, fontWeight: 600, lineHeight: '28px' }}
            >
              DEVFIVE
            </strong>
          }
          onNavigate={stay}
        >
          {
            'Devfive Inc. | CEO: Jeongmin Oh | Number: 868-86-03159\n81, Masang-ro 140beon-gil, Goyang-si'
          }
        </Footer>
      </Box>
    </Box>
  )
}
