/** The most page numbers shown, and how many are left where those do not fit */
export const PAGES = 5
export const FEWER_PAGES = 3
/** With more pages than this, buttons lead to the first and the last one */
export const MANY_PAGES = 20

/** A page there is: whole, from 1 to the last one */
export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(Math.floor(page) || 1, 1), totalPages)
}

/** Where numbers are left out, before or after those around the current page */
export type Gap = 'before' | 'after'

/** The page numbers to show between the first and the last one, which always show */
export function pagesWithEnds(
  page: number,
  totalPages: number,
): (number | Gap)[] {
  // All of them where only one more would be left out
  if (totalPages <= PAGES + 1) return pagesAround(page, totalPages, PAGES + 1)
  if (page < PAGES) {
    return [...pagesAround(1, totalPages, PAGES), 'after', totalPages]
  }
  if (page > totalPages - PAGES + 1) {
    return [1, 'before', ...pagesAround(totalPages, totalPages, PAGES)]
  }
  return [
    1,
    'before',
    ...pagesAround(page, totalPages, FEWER_PAGES),
    'after',
    totalPages,
  ]
}

/** The page numbers to show: `count` of them with the current one in the middle, or as close as the ends let it be */
export function pagesAround(
  page: number,
  totalPages: number,
  count: number,
): number[] {
  const start = clampPage(page - Math.floor(count / 2), totalPages - count + 1)
  return Array.from(
    { length: Math.min(count, totalPages) },
    (_, index) => Math.max(start, 1) + index,
  )
}
