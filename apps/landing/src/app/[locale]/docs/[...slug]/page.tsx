import {
  englishSlugs,
  LocalizedContent,
  localizedMetadata,
} from '@/i18n/localized-page'

interface LocalizedDocPageProps {
  params: Promise<{ locale: string; slug: string[] }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return englishSlugs('docs').map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: LocalizedDocPageProps) {
  const { locale, slug } = await params
  return localizedMetadata(locale, ['docs', ...slug])
}

export default async function LocalizedDocPage({
  params,
}: LocalizedDocPageProps) {
  const { locale, slug } = await params
  return <LocalizedContent inSection locale={locale} slug={['docs', ...slug]} />
}
