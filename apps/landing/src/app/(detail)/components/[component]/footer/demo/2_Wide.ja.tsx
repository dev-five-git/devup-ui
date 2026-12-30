'use client'

import { Footer } from '@devup-ui/components'
import { Box } from '@devup-ui/react'

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

export default function Wide() {
  return (
    <Box overflowX="auto">
      <Box w="1280px">
        <Footer
          contact={{
            email: 'contact@devfive.kr',
            hours: '09:00 ~ 18:00',
            note: '土日・祝日は休業です',
            tel: '010-1234-5678',
            title: 'カスタマーサポート',
          }}
          copyright="© 2021-2026 Devfive"
          labels={{ email: 'メール', links: 'ポリシーと情報', tel: '電話' }}
          links={[
            { href: '/privacy', label: 'プライバシーポリシー' },
            { href: '/terms', label: '利用規約' },
            { href: '/copyright', label: '著作権ポリシー' },
            { href: '/accessibility', label: 'Webアクセシビリティ方針' },
            { href: '/map', label: 'サイトマップ' },
            { href: '/directions', label: 'アクセス' },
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
            '株式会社Devfive | 代表 オ・ジョンミン | 事業者登録番号 868-86-03159\n京畿道高陽市マサンロ140番ギル81'
          }
        </Footer>
      </Box>
    </Box>
  )
}
