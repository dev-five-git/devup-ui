import DocsLayout from '@/app/(detail)/docs/layout'

/** Of the section and not of each page, so that the bar beside it stays from page to page */
export default function LocalizedDocsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <DocsLayout>{children}</DocsLayout>
}
