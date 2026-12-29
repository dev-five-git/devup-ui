'use client'

import { useSearchParams } from 'next/navigation'

interface QueryRouter {
  replace(href: string, options?: { scroll?: boolean }): void
}

export function useQueryParam(name: string) {
  return useSearchParams().get(name)
}

/** The page stays where it is read, as only what is over it changes */
export function replaceQuery(router: QueryRouter, href: string) {
  router.replace(href, { scroll: false })
}
