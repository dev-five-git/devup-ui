export interface SearchPage {
  title: string
  description: string
  text: string
  url: string
  /** What it is called in the language of the page, besides its title */
  names?: string[]
}

export function getKind({ url }: SearchPage) {
  if (url.startsWith('/components/')) return 'component'
  return url.startsWith('/docs/api/') ? 'api' : 'docs'
}

/** `Date Picker`, `date-picker` and `DatePicker` are one name */
const nameOf = (text: string) => text.toLowerCase().replace(/[\s-]+/gu, '')

/** 0 is the name itself, and 3 is a page that has the query in its text only */
function rank({ title, url, names: others = [] }: SearchPage, query: string) {
  const slug = url.slice(url.lastIndexOf('/') + 1)
  const names = [title, slug, ...others].map(nameOf)
  const name = nameOf(query)
  if (names.includes(name)) return 0
  if (names.some((item) => item.startsWith(name))) return 1
  return names.some((item) => item.includes(name)) ? 2 : 3
}

export function searchPages(pages: SearchPage[], query: string) {
  const text = query.trim().toLowerCase()
  if (!nameOf(text)) return []
  return pages
    .map((page) => ({ page, rank: rank(page, text) }))
    .filter(
      ({ page, rank }) => rank < 3 || page.text.toLowerCase().includes(text),
    )
    .sort((a, b) => a.rank - b.rank)
    .map(({ page }) => page)
}
