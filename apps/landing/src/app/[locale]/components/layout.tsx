import ComponentsLayout from '@/app/(detail)/components/layout'

/** Of the section and not of each page, so that the bar beside it stays from page to page */
export default function LocalizedComponentsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <ComponentsLayout>{children}</ComponentsLayout>
}
