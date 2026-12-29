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

export default function Default() {
  return (
    <Footer
      contact={{
        email: 'contact@devfive.kr',
        hours: '09:00 ~ 18:00',
        note: '주말과 공휴일은 쉽니다',
        tel: '010-1234-5678',
        title: '고객센터',
      }}
      copyright="© 2021-2026 데브파이브"
      labels={{ email: '이메일', tel: '전화' }}
      logo={<Logo />}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: '개인정보 처리방침', strong: true },
        { href: '/terms', label: '이용약관' },
      ]}
    >
      {
        '(주)데브파이브 | 대표 오정민 | 사업자등록번호 868-86-03159\n경기 고양시 마상로140번길 81'
      }
    </Footer>
  )
}
