import type { ElementType, MouseEvent, ReactNode } from 'react'

export interface HeaderLink {
  label: ReactNode
  /** Where it goes, which also tells it from the others */
  href: string
}

/** A page, or pages under one name */
export type HeaderItem =
  | (HeaderLink & { items?: undefined })
  | { label: ReactNode; items: HeaderLink[] }

/** What a link needs besides its look */
export interface LinkProps {
  as: ElementType
  'aria-current': 'page' | undefined
  href: string
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
}

export interface HeaderPart {
  items: HeaderItem[]
  current?: string
  link: (href: string) => LinkProps
  itemClassName?: string
  subItemClassName?: string
}

export const keyOf = (item: HeaderItem) =>
  item.items ? `items ${item.items[0]?.href}` : item.href

/** Whether it is the page the user is on, or has it under it */
export const holds = (item: HeaderItem, current: string | undefined) =>
  current !== undefined &&
  (item.items
    ? item.items.some(({ href }) => href === current)
    : item.href === current)
