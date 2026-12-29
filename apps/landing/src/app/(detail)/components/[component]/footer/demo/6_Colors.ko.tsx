'use client'

import { Footer } from '@devup-ui/components'

function Logo() {
  return (
    <strong style={{ fontSize: 20, fontWeight: 600, lineHeight: '28px' }}>
      DEVFIVE
    </strong>
  )
}

const PRIMARY = 'var(--primary, #634AF8)'
const ON_PRIMARY = 'var(--onPrimary, #FFF)'
const LINE = `color-mix(in srgb, ${ON_PRIMARY} 30%, transparent)`

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

export default function Colors() {
  return (
    <Footer
      colors={{
        background: PRIMARY,
        caption: ON_PRIMARY,
        familySite: PRIMARY,
        familySiteHover: 'var(--primaryHover, #5235DC)',
        familySiteText: ON_PRIMARY,
        field: LINE,
        line: LINE,
        link: ON_PRIMARY,
        primaryFocus: ON_PRIMARY,
        text: ON_PRIMARY,
        title: ON_PRIMARY,
      }}
      contact={{ email: 'contact@devfive.kr', tel: '010-1234-5678' }}
      copyright="© 2021-2026 데브파이브"
      familySites={[
        { href: 'https://devfive.kr', label: '데브파이브' },
        { href: 'https://devup-ui.com', label: 'Devup UI' },
      ]}
      labels={{ email: '이메일', familySites: '패밀리 사이트', tel: '전화' }}
      logo={<Logo />}
      onNavigate={stay}
    />
  )
}
