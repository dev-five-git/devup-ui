import {
  metadata as siteMetadata,
  SiteLayout,
} from '@/components/layout/SiteLayout'
import {
  DEFAULT_LOCALE,
  isSiteLocale,
  TRANSLATED_LOCALES,
} from '@/i18n/locales'

export const metadata = siteMetadata
export const dynamicParams = false

export function generateStaticParams() {
  return TRANSLATED_LOCALES.map((locale) => ({ locale }))
}

export default async function LocalizedLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  // dynamicParams rejects unsupported locales. The 404 shell uses English.
  return (
    <SiteLayout locale={isSiteLocale(locale) ? locale : DEFAULT_LOCALE}>
      {children}
    </SiteLayout>
  )
}
