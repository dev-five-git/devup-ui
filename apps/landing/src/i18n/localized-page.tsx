import { globSync } from 'node:fs'
import { resolve } from 'node:path'

import type { Metadata } from 'next'

import { COMPONENT_GROUPS } from '@/constants'

import { translatedPages } from './pages'

/** The parts of the site whose layout stays from page to page, as the bar beside them does */
export type Section = 'components' | 'docs'
const SECTIONS: string[] = ['components', 'docs'] satisfies Section[]

/** The English pages of a section without its name, or those of none, as the parts of their paths */
export function englishSlugs(section?: Section): string[][] {
  const pages = globSync('**/page.{mdx,tsx}', {
    cwd: resolve(process.cwd(), 'src/app/(detail)'),
  })
  const slugs = [
    ...pages
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => !file.includes('['))
      .map((file) => file.replace(/(?:^|\/)page\.(mdx|tsx)$/u, '')),
    ...Object.values(COMPONENT_GROUPS)
      .flat()
      .map((name) => `components/${name}`),
  ].map((path) => (path ? path.split('/') : []))
  return section
    ? slugs.filter(([first]) => first === section).map((slug) => slug.slice(1))
    : slugs.filter(([first = '']) => !SECTIONS.includes(first))
}

const translationOf = (locale: string, slug: string[]) =>
  translatedPages[['', locale, ...slug].join('/')]

export async function localizedMetadata(
  locale: string,
  slug: string[],
): Promise<Metadata> {
  const page = await translationOf(locale, slug)?.load()
  return page?.metadata ?? { robots: { index: false } }
}

interface LocalizedContentProps {
  locale: string
  slug: string[]
  /** Whether the route has the outermost layout of the page itself */
  inSection?: boolean
}

/** A page in another language, or the way to the English one where it is not translated */
export async function LocalizedContent({
  locale,
  slug,
  inSection = false,
}: LocalizedContentProps) {
  const href = `/${slug.join('/')}`
  const translation = translationOf(locale, slug)
  if (!translation) {
    // HTML refresh supports the static host and browsers without JavaScript.
    return (
      <>
        <meta content={`0;url=${href}`} httpEquiv="refresh" />
        <a href={href}>Continue to the English page</a>
      </>
    )
  }
  const { default: Content } = await translation.load()
  return translation.layouts
    .slice(inSection ? 1 : 0)
    .reduceRight((children, Layout) => <Layout>{children}</Layout>, <Content />)
}
