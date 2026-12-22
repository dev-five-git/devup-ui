/** How many pages it takes to show items, a number of them to a page */
export function pagesFor(totalItems: number, pageSize: number): number {
  return Math.max(Math.ceil(totalItems / pageSize), 1)
}

/** The first and the last item of a page, from 1; 0 where there are none */
export function itemsOn(
  page: number,
  pageSize: number,
  totalItems: number,
): [first: number, last: number] {
  if (totalItems < 1) return [0, 0]
  return [(page - 1) * pageSize + 1, Math.min(page * pageSize, totalItems)]
}

/** The page the first item of a page is on once there are more or fewer to a page */
export function pageAfterResize(
  page: number,
  pageSize: number,
  nextSize: number,
): number {
  return Math.floor(((page - 1) * pageSize) / nextSize) + 1
}
