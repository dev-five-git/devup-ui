import {
  englishSlugs,
  LocalizedContent,
  localizedMetadata,
} from '@/i18n/localized-page'

interface LocalizedComponentPageProps {
  params: Promise<{ locale: string; slug: string[] }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return englishSlugs('components').map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: LocalizedComponentPageProps) {
  const { locale, slug } = await params
  return localizedMetadata(locale, ['components', ...slug])
}

export default async function LocalizedComponentPage({
  params,
}: LocalizedComponentPageProps) {
  const { locale, slug } = await params
  return (
    <LocalizedContent
      inSection
      locale={locale}
      slug={['components', ...slug]}
    />
  )
}
