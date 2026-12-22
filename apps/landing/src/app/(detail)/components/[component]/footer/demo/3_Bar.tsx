'use client'

import { Footer } from '@devup-ui/components'
import { useState } from 'react'

function Logo() {
  return <strong style={{ fontSize: 28, lineHeight: 1.2 }}>DEVFIVE</strong>
}

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

/**
 * **Languages and other places**
 * `languages`, `social` and `familySites` are in a row over the rest. Icons of eight places are known by their `type`, and others take an `icon` and a `label`. What a button opens goes up where there is no room under it.
 */
export default function Bar() {
  const [language, setLanguage] = useState('en')

  return (
    <Footer
      copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
      familySites={[
        { href: 'https://devfive.kr', label: 'Devfive' },
        { href: 'https://devup-ui.com', label: 'Devup UI' },
      ]}
      highlight="Customer center: contact@devfive.kr"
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
