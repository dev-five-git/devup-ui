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
      copyright="© 2021-2026 Devfive"
      labels={{ menus: 'サイトマップ' }}
      logo={<Logo />}
      menus={[
        {
          title: '製品',
          items: [
            { href: '/payments', label: '決済' },
            { href: '/invoices', label: '請求書' },
            { href: '/reports', label: 'レポート' },
          ],
        },
        {
          title: '会社情報',
          items: [
            { href: '/team', label: 'チーム紹介' },
            { href: '/careers', label: '採用情報' },
          ],
        },
        {
          title: 'サポート',
          items: [
            { href: '/guides', label: 'ご利用ガイド' },
            { href: '/status', label: 'サービス稼働状況' },
          ],
        },
      ]}
      onNavigate={stay}
      policies={[
        { href: '/privacy', label: 'プライバシーポリシー', strong: true },
        { href: '/terms', label: '利用規約' },
      ]}
    >
      株式会社Devfive | 代表 オ・ジョンミン
    </Footer>
  )
}
