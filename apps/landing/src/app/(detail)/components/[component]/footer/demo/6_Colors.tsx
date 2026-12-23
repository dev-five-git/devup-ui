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
 * **Colors**
 * The footer is as dark in the light theme as in the dark one. Use the `colors` prop for others: its background, text (`title`, `text`, `caption`), links, lines and the button of the other sites.
 */
export default function Colors() {
  return (
    <Footer
      colors={{
        background: '#12331D',
        caption: '#A9CDB5',
        familySite: '#1B4A2A',
        familySiteHover: '#2A6B3E',
        field: '#4C8A60',
        line: '#2A5A39',
        link: '#B5E3C3',
        primaryFocus: '#8FD3A3',
      }}
      contact={{ email: 'contact@devfive.kr', tel: '010-1234-5678' }}
      copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
      familySites={[
        { href: 'https://devfive.kr', label: 'Devfive' },
        { href: 'https://devup-ui.com', label: 'Devup UI' },
      ]}
      logo={<Logo />}
      onNavigate={stay}
    />
  )
}
