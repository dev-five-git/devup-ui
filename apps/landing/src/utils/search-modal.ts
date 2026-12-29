import { replaceQuery } from './use-query-param'

type QueryRouter = Parameters<typeof replaceQuery>[0]

/** Safari fails at 100 changes of the address in 10 seconds, and each of these makes two */
const PACE = 300

let opener: HTMLElement | null = null
let typing: ReturnType<typeof setTimeout> | undefined
let typedAt = 0

/** `from` has the focus again once the search is closed */
export function openSearch(router: QueryRouter, from: HTMLElement | null) {
  opener = from
  replaceQuery(router, '?search=1')
}

/** What is typed after the last search is not searched for any more */
export function stopTyping() {
  clearTimeout(typing)
}

export function searchFor(router: QueryRouter, query: string) {
  stopTyping()
  typing = setTimeout(
    () => {
      typedAt = Date.now()
      replaceQuery(router, `?search=1&query=${encodeURIComponent(query)}`)
    },
    Math.max(0, typedAt + PACE - Date.now()),
  )
}

export function closeSearch(router: QueryRouter) {
  stopTyping()
  replaceQuery(router, '?')
  opener?.focus({ preventScroll: true })
  opener = null
}
