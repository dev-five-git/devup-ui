import { getSentences, isJapanese, shorten } from './mdx-prose'

/** Of what is seen of a page in the results */
const LENGTH = 100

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

/** The sentence that has the query in it, as it tells why the page is here. In code only, it is what the page is about */
function describe({ description, text }: SearchPage, query: string) {
  const has = (item: string) => item.toLowerCase().includes(query)
  if (has(description)) return description
  const sentence = getSentences(text).find(has)
  if (!sentence) return description
  const start = shorten(sentence, LENGTH)
  if (has(start)) return start
  const near = sentence.toLowerCase().indexOf(query) - LENGTH / 4
  const from = isJapanese(sentence) ? near : sentence.indexOf(' ', near) + 1
  return `...${shorten(sentence.slice(from), LENGTH)}`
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
    .map(({ page, rank }) =>
      rank < 3 ? page : { ...page, description: describe(page, text) },
    )
}
