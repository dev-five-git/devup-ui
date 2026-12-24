import type { ReactNode } from 'react'

/** The column rows are in the order of, and which way */
export interface TableSort {
  key: string
  direction: 'asc' | 'desc'
}

/** What a column is narrowed down to, from its header */
export interface TableFilter {
  options: { label?: string; value: string; disabled?: boolean }[]
  /** The values that are chosen. None is the same as all of them */
  value: string[]
  /** Called with the values that are chosen as the user is done with it */
  onChange: (value: string[]) => void
}

export interface TableColumn<T> {
  /** Tells it from the others, and which value of a row it has without `cell` */
  key: string
  header: ReactNode
  /** The name of it where `header` is not text */
  label?: string
  /** What it has of a row. Text that is too long for it is cut off, and shown whole in a tooltip */
  cell?: (row: T) => ReactNode
  /** A smaller line under it */
  note?: (row: T) => ReactNode
  /** `end` for amounts and counts */
  align?: 'start' | 'end'
  /** Pixels. Columns without it share the room there is left */
  width?: number
  /** Puts two rows in order, the smaller one first. The table sorts its rows by it */
  compare?: (a: T, b: T) => number
  /** Whether its header sorts without `compare`, as where a server does: the rows are shown in the order they are in */
  sortable?: boolean
  filter?: TableFilter
}

export interface TableLabels {
  /** The checkbox of a row, before what is in its first column */
  select?: string
  /** The checkbox of all rows */
  selectAll?: string
  /** How many rows are selected, over cards */
  selected?: (count: number) => string
  /** The column of `actions` */
  actions?: string
  /** The button that ends choosing what to filter by */
  done?: string
  /** How many values a column is filtered by, for a screen reader */
  filtered?: (count: number) => string
  loading?: string
  /** The button of `error` */
  retry?: string
}

export interface TableNotice {
  title: ReactNode
  description?: ReactNode
  /** 24px high and wide, in `currentColor` */
  icon?: ReactNode
}

export interface TableClassNames {
  table?: string
  head?: string
  row?: string
  cell?: string
  footer?: string
}

/** The name of a column as text, which a card has beside its value */
export const nameOf = <T>({ header, key, label }: TableColumn<T>) =>
  label ?? (typeof header === 'string' ? header : key)
