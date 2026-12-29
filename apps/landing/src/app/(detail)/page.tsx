import { Box } from '@devup-ui/react'
import { Metadata } from 'next'

import { Container } from '@/components/Container'
import { Discord } from '@/components/Discord'

import { Bench } from '../Bench'
import { Feature } from '../Feature'
import { ReactNative } from '../ReactNative'
import { TopBanner } from '../TopBanner'

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
    languages: {
      en: '/',
      ja: '/ja',
      ko: '/ko',
      'x-default': '/',
    },
  },
}

export default function HomePage() {
  return (
    <>
      <TopBanner />
      <Bench />
      <Feature />
      <ReactNative />
      <Container>
        <Box px={4} py="40px">
          <Discord />
        </Box>
      </Container>
    </>
  )
}
