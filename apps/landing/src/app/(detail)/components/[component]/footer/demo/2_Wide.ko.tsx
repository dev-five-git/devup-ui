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
            note: '주말과 공휴일은 쉽니다',
            tel: '010-1234-5678',
            title: '고객센터',
          }}
          copyright="© 2021-2026 데브파이브"
          labels={{ email: '이메일', links: '정책 및 정보', tel: '전화' }}
          links={[
            { href: '/privacy', label: '개인정보 처리방침' },
            { href: '/terms', label: '이용약관' },
            { href: '/copyright', label: '저작권정책' },
            { href: '/accessibility', label: '웹접근성정책' },
            { href: '/map', label: '사이트맵' },
            { href: '/directions', label: '찾아오시는 길' },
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
            '(주)데브파이브 | 대표 오정민 | 사업자등록번호 868-86-03159\n경기 고양시 마상로140번길 81'
          }
        </Footer>
      </Box>
    </Box>
  )
}
