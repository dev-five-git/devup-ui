'use client'

import { Footer } from '@devup-ui/components'

function Logo() {
  return (
    <strong style={{ fontSize: 20, fontWeight: 600, lineHeight: '28px' }}>
      DEVFIVE
    </strong>
  )
}

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

/**
 * **Menus**
 * With `menus` the pages of the site are in columns beside the company, which fold under it where the footer is narrow. They are there in place of `contact` and `awards`.
 */
export default function Menus() {
  return (
    <Footer
      copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
      logo={<Logo />}
      menus={[
        {
          title: 'Products',
          items: [
            { href: '/payments', label: 'Payments' },
            { href: '/invoices', label: 'Invoices' },
            { href: '/reports', label: 'Reports' },
          ],
        },
        {
          title: 'Company',
          items: [
            { href: '/team', label: 'Team' },
            { href: '/careers', label: 'Careers' },
          ],
        },
        {
          title: 'Help',
          items: [
            { href: '/guides', label: 'Guides' },
            { href: '/status', label: 'Status' },
          ],
        },
      ]}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: 'Privacy policy', strong: true },
        { href: '/terms', label: 'Terms of use' },
      ]}
    >
      Devfive Inc. | CEO: Jeongmin Oh
    </Footer>
  )
}
