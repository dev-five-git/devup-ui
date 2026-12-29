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

export default function Menus() {
  return (
    <Footer
      copyright="© 2021-2026 데브파이브"
      labels={{ menus: '사이트맵' }}
      logo={<Logo />}
      menus={[
        {
          title: '제품',
          items: [
            { href: '/payments', label: '결제' },
            { href: '/invoices', label: '청구서' },
            { href: '/reports', label: '보고서' },
          ],
        },
        {
          title: '회사',
          items: [
            { href: '/team', label: '팀 소개' },
            { href: '/careers', label: '채용' },
          ],
        },
        {
          title: '고객 지원',
          items: [
            { href: '/guides', label: '이용 안내' },
            { href: '/status', label: '서비스 상태' },
          ],
        },
      ]}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: '개인정보 처리방침', strong: true },
        { href: '/terms', label: '이용약관' },
      ]}
    >
      (주)데브파이브 | 대표 오정민
    </Footer>
  )
}
