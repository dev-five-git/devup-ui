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
              스타트업 데모데이
              <br />
              <strong>5위</strong>
            </>
          ),
        },
        {
          image: <Medal color="#674DC7" />,
          label: (
            <>
              올해의 브랜드
              <br />
              <strong>대상</strong>
            </>
          ),
        },
      ]}
      copyright="© 2021-2026 데브파이브"
      labels={{ awards: '수상 내역', links: '정책 및 정보' }}
      links={[
        { href: '/privacy', label: '개인정보 처리방침' },
        { href: '/terms', label: '이용약관' },
        { href: '/cookies', label: '쿠키 정책' },
      ]}
      linksDivider="dot"
      logo={<Logo />}
      onNavigate={stay}
    />
  )
}
