import {
  englishSlugs,
  LocalizedContent,
  localizedMetadata,
} from '@/i18n/localized-page'

interface LocalizedPageProps {
  params: Promise<{ locale: string; slug?: string[] }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return englishSlugs().map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: LocalizedPageProps) {
  const { locale, slug = [] } = await params
  return localizedMetadata(locale, slug)
}

export default async function LocalizedPage({ params }: LocalizedPageProps) {
  const { locale, slug = [] } = await params
  return <LocalizedContent locale={locale} slug={slug} />
}
