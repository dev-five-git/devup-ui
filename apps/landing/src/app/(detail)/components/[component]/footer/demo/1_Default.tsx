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
 * **Default**
 * The company goes inside, under a `logo`. A line of a string breaks where a `|` is. `policies` are links of which `strong` ones stand out, and `contact` calls and writes to the company. They are under each other here, and side by side where the footer is 1280px wide or more, as in the next example. `onNavigate` is only here to keep the links from leaving this page.
 */
export default function Default() {
  return (
    <Footer
      contact={{
        email: 'contact@devfive.kr',
        hours: '09:00 ~ 18:00',
        note: 'Closed on weekends and holidays',
        tel: '010-1234-5678',
        title: 'Customer center',
      }}
      copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
      logo={<Logo />}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: 'Privacy policy', strong: true },
        { href: '/terms', label: 'Terms of use' },
      ]}
    >
      {
        'Devfive Inc. | CEO: Jeongmin Oh | Number: 868-86-03159\n81, Masang-ro 140beon-gil, Goyang-si'
      }
    </Footer>
  )
}
