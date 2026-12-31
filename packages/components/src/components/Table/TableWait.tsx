'use client'

import { Box, css, keyframes } from '@devup-ui/react'

import { clsx } from '../../utils/clsx'
import { nameOf, type TableColumn } from './types'

const pulse = keyframes({ from: { opacity: 1 }, to: { opacity: 0.4 } })

/** Pixels of the bars in the first column, one for each row, and in the others */
const FIRST = [72, 112, 64, 48, 56]
const OTHERS = 64

const card = css({
  _container: {
    '(max-width: 639.98px)': {
      display: 'block',
      p: '15px 16px 16px',
    },
  },
})

const besideCheck = css({
  _container: { '(max-width: 639.98px)': { pl: '48px' } },
})

const title = css({
  _container: { '(max-width: 639.98px)': { h: '32px', mb: '8px', p: '0' } },
})

const value = css({
  _container: {
    '(max-width: 639.98px)': {
      gap: '16px',
      h: '20px',
      justifyContent: 'flex-start',
      p: '0',
      selectors: {
        '& + &': { mt: '4px' },
        '&::before': {
          color: 'var(--caption, light-dark(#595963, #D4D4D9))',
          content: 'attr(data-label)',
          flexShrink: 0,
          w: '88px',
        },
      },
    },
  },
})

const gone = css({
  _container: { '(max-width: 639.98px)': { display: 'none' } },
})

interface TableWaitProps<T> {
  actions: boolean
  cards: boolean
  columns: TableColumn<T>[]
  selectable: boolean
  small: boolean
}

/** Gray bars where the rows are going to be. That it is loading is said beside the table */
export function TableWait<T>({
  actions,
  cards,
  columns,
  selectable,
  small,
}: TableWaitProps<T>) {
  return (
    <Box
      aria-hidden="true"
      as="tbody"
      display="block"
      role="rowgroup"
      styleOrder={1}
    >
      {FIRST.map((width) => (
        <Box
          key={width}
          as="tr"
          borderTop="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
          boxSizing="border-box"
          className={clsx(cards && card, cards && selectable && besideCheck)}
          display="grid"
          gridTemplateColumns="var(--tableColumns)"
          minH={small ? '40px' : '48px'}
          role="row"
          styleOrder={1}
        >
          {selectable && (
            <Box
              as="td"
              className={clsx(cards && gone)}
              p="0"
              role="cell"
              styleOrder={1}
            />
          )}
          {columns.map((column, index) => (
            <Box
              key={column.key}
              alignItems="center"
              as="td"
              boxSizing="border-box"
              className={clsx(cards && (index === 0 ? title : value))}
              data-label={cards && index > 0 ? nameOf(column) : undefined}
              display="flex"
              justifyContent={
                column.align === 'end' ? 'flex-end' : 'flex-start'
              }
              minW="0"
              px="16px"
              py="0"
              role="cell"
              styleOrder={1}
            >
              <Box
                _motionReduce={{ animation: 'none' }}
                animation={`${pulse} 1s ease-in-out infinite alternate`}
                as="span"
                bg="var(--border, light-dark(#E6E6E9, #43434C))"
                borderRadius="4px"
                display="block"
                h="12px"
                maxW="100%"
                styleOrder={1}
                w={`${index === 0 ? width : OTHERS}px`}
              />
            </Box>
          ))}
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
      ))}
    </Box>
  )
}
