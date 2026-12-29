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

function Medal({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 58 58" width="40">
      <circle cx="29" cy="29" fill={color} r="28" />
      <path
        d="M29 13l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5-9.4-5-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z"
        fill="#FFF"
      />
    </svg>
  )
}

export default function Links() {
  return (
    <Footer
      awards={[
        {
          image: <Medal color="#C79A3B" />,
          label: (
            <>
              スタートアップ・デモデー
              <br />
              <strong>5位</strong>
            </>
          ),
        },
        {
          image: <Medal color="#674DC7" />,
          label: (
            <>
              ブランド・オブ・ザ・イヤー
              <br />
              <strong>大賞</strong>
            </>
          ),
        },
      ]}
      copyright="© 2021-2026 Devfive"
      labels={{ awards: '受賞歴', links: 'ポリシーと情報' }}
      links={[
        { href: '/privacy', label: 'プライバシーポリシー' },
        { href: '/terms', label: '利用規約' },
        { href: '/cookies', label: 'Cookieポリシー' },
      ]}
      linksDivider="dot"
      logo={<Logo />}
      onNavigate={stay}
    />
  )
}
