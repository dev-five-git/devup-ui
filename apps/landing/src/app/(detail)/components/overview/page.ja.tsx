import type { Metadata } from 'next'

import { ComponentsOverview } from './ComponentsOverview'
import Description from './Description.ja.mdx'

export const metadata: Metadata = {
  title: 'Devup UIコンポーネント',
  description: 'Devup UIで使用できるコンポーネントライブラリをご覧ください。',
  alternates: {
    canonical: '/ja/components/overview',
    languages: {
      en: '/components/overview',
      ja: '/ja/components/overview',
      ko: '/ko/components/overview',
      'x-default': '/components/overview',
    },
  },
  openGraph: {
    title: 'Devup UIコンポーネント',
    description: 'Devup UIで使用できるコンポーネントライブラリをご覧ください。',
    url: '/ja/components/overview',
    siteName: 'Devup UI',
    images: ['/og-image.png'],
    locale: 'ja_JP',
  },
}

export default function Page() {
  return <ComponentsOverview Description={Description} locale="ja" />
}
