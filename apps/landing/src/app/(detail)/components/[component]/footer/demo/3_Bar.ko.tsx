'use client'

import { Footer } from '@devup-ui/components'
import { useState } from 'react'

function Logo() {
  return (
    <strong style={{ fontSize: 20, fontWeight: 600, lineHeight: '28px' }}>
      DEVFIVE
    </strong>
  )
}

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

export default function Bar() {
  const [language, setLanguage] = useState('ko')

  return (
    <Footer
      copyright="© 2021-2026 데브파이브"
      familySites={[
        { href: 'https://devfive.kr', label: '데브파이브' },
        { href: 'https://devup-ui.com', label: 'Devup UI' },
      ]}
      highlight="고객센터: contact@devfive.kr"
      labels={{ familySites: '패밀리 사이트', language: '언어' }}
      language={language}
      languages={[
        { label: '한국어', value: 'ko' },
        { label: 'English', value: 'en' },
        { label: '日本語', value: 'ja' },
        { label: '中文', value: 'zh' },
      ]}
      logo={<Logo />}
      onLanguageChange={setLanguage}
      onNavigate={stay}
      social={[
        { href: 'https://www.facebook.com', type: 'facebook' },
        { href: 'https://www.instagram.com', type: 'instagram' },
        { href: 'https://pf.kakao.com', type: 'kakao' },
        { href: 'https://x.com', type: 'x' },
        { href: 'https://www.youtube.com', type: 'youtube' },
        { href: 'https://blog.naver.com', type: 'blog' },
      ]}
    />
  )
}
