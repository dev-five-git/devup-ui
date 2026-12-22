/** The most page numbers shown, and how many are left where those do not fit */
export const PAGES = 5
export const FEWER_PAGES = 3
/** With more pages than this, buttons lead to the first and the last one */
export const MANY_PAGES = 20

/** A page there is: whole, from 1 to the last one */
export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(Math.floor(page) || 1, 1), totalPages)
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
