import type { ElementType, MouseEvent, ReactNode } from 'react'

export interface FooterLink {
  label: ReactNode
  /** Where it goes, which also tells it from the others */
  href: string
}

/** What a link of the site needs besides its look */
export type LinkOf = (href: string) => {
  as: ElementType
  href: string
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
}

/** What a link to another site needs */
export const elsewhere = { rel: 'noreferrer', target: '_blank' }
