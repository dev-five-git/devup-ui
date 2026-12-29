import { replaceQuery } from './use-query-param'

type QueryRouter = Parameters<typeof replaceQuery>[0]

let opener: HTMLElement | null = null

/** `from` has the focus again once the search is closed */
export function openSearch(router: QueryRouter, from: HTMLElement | null) {
  opener = from
  replaceQuery(router, '?search=1')
}

export function closeSearch(router: QueryRouter) {
  replaceQuery(router, '?')
  opener?.focus({ preventScroll: true })
  opener = null
}
