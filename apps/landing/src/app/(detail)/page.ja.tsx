import { Box } from '@devup-ui/react'
import type { Metadata } from 'next'

import { Bench } from '@/app/Bench'
import { Feature } from '@/app/Feature'
import { ReactNative } from '@/app/ReactNative'
import { TopBanner } from '@/app/TopBanner'
import { Container } from '@/components/Container'
import { Discord } from '@/components/Discord'

const description =
  'Zero Config、Zero FOUC、Zero Runtimeを実現するCSS-in-JSプリプロセッサ'

export const metadata: Metadata = {
  description,
  alternates: {
    canonical: '/ja',
    languages: {
      en: '/',
      ja: '/ja',
      ko: '/ko',
      'x-default': '/',
    },
  },
  openGraph: {
    title: 'Devup UI',
    description,
    images: ['https://devup-ui.com/og-image.png'],
    locale: 'ja_JP',
    siteName: 'Devup UI',
    type: 'website',
    url: '/ja',
  },
}

export default function HomePage() {
  return (
    <>
      <TopBanner locale="ja" />
      <Bench locale="ja" />
      <Feature locale="ja" />
      <ReactNative locale="ja" />
      <Container>
        <Box px={4} py="40px">
          <Discord locale="ja" />
        </Box>
      </Container>
    </>
  )
}
