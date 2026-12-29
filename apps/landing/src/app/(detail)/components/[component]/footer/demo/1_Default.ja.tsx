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
        note: '土日・祝日は休業です',
        tel: '010-1234-5678',
        title: 'カスタマーサポート',
      }}
      copyright="© 2021-2026 Devfive"
      labels={{ email: 'メール', tel: '電話' }}
      logo={<Logo />}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: 'プライバシーポリシー', strong: true },
        { href: '/terms', label: '利用規約' },
      ]}
    >
      {
        '株式会社Devfive | 代表 オ・ジョンミン | 事業者登録番号 868-86-03159\n京畿道高陽市マサンロ140番ギル81'
      }
    </Footer>
  )
}
