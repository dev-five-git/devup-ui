'use client'

import { Box, css } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { clsx } from '../../utils/clsx'
import { nameOf, type TableColumn } from './types'

const line = css({
  _container: {
    '(max-width: 639.98px)': {
      alignItems: 'center',
      display: 'flex',
      flexWrap: 'wrap',
      gap: '4px 16px',
      minH: '48px',
      px: '16px',
      py: '8px',
    },
  },
})

const total = css({
  _container: { '(max-width: 639.98px)': { p: '0' } },
})

/** What is not there takes no room in a line */
const gone = css({
  _container: { '(max-width: 639.98px)': { display: 'none' } },
})

const pushAway = css({
  _container: { '(max-width: 639.98px)': { mr: 'auto' } },
})

/** Only one of them is clear without its name */
const named = css({
  _container: {
    '(max-width: 639.98px)': {
      gap: '8px',
      selectors: {
        '&::before': {
          color: 'var(--caption, light-dark(#595963, #D4D4D9))',
          content: 'attr(data-label)',
          fontWeight: 400,
        },
      },
    },
  },
})

interface TableFootProps<T> {
  actions: boolean
  cards: boolean
  className?: string
  columns: TableColumn<T>[]
  footer: Record<string, ReactNode>
  selectable: boolean
  small: boolean
}

export function TableFoot<T>({
  actions,
  cards,
  className,
  columns,
  footer,
  selectable,
  small,
}: TableFootProps<T>) {
  const before = selectable ? 1 : 0
  // A cell goes on over the empty ones after it, which leaves room for a name of the line
  const cells = columns.flatMap((column, index) => {
    const content = footer[column.key]
    if (content === undefined && index > 0) return []
    const next = columns.findIndex(
      ({ key }, other) => other > index && footer[key] !== undefined,
    )
    const end = next === -1 ? columns.length : next
    return { column, content, index, span: end - index }
  })
  const totals = cells.filter(({ index }) => index > 0).length

  return (
    <Box as="tfoot" display="block" role="rowgroup" styleOrder={1}>
      <Box
        as="tr"
        bg="var(--tableHead, light-dark(#F4F4F6, #101015))"
        borderTop="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
        boxSizing="border-box"
        className={clsx(cards && line, className)}
        display="grid"
        fontWeight="600"
        gridTemplateColumns="var(--tableColumns)"
        minH={small ? '40px' : '48px'}
        role="row"
        styleOrder={1}
      >
        {cells.map(({ column, content, index, span }) => {
          const first = index === 0
          const from = first ? 1 : index + before + 1
          const to = index + before + 1 + span
          return (
            <Box
              key={column.key}
              alignItems="center"
              aria-colindex={from}
              aria-colspan={to - from}
              as="td"
              boxSizing="border-box"
              className={clsx(
                cards && total,
                cards && first && pushAway,
                cards && !first && totals > 1 && named,
              )}
              data-label={cards && !first ? nameOf(column) : undefined}
              display="flex"
              gridColumn={`${from} / ${to}`}
              justifyContent={
                column.align === 'end' ? 'flex-end' : 'flex-start'
              }
              minW="0"
              px="16px"
              py="4px"
              role="cell"
              styleOrder={1}
              whiteSpace="nowrap"
            >
              {content}
            </Box>
          )
        })}
        {actions && (
          <Box
            as="td"
            className={clsx(cards && gone)}
            p="0"
            role="cell"
            styleOrder={1}
          />
        )}
      </Box>
    </Box>
  )
}
