'use client'

import { Box, css } from '@devup-ui/react'
import { useId } from 'react'

import { clsx } from '../../utils/clsx'
import {
  IconChevronDown,
  IconChevronsUpDown,
  IconChevronUp,
} from '../../utils/icons'
import { Checkbox } from '../Checkbox'
import { CHECK } from './columns'
import { HeadButton } from './HeadButton'
import { HeadFilter } from './HeadFilter'
import {
  nameOf,
  type TableColumn,
  type TableLabels,
  type TableSort,
} from './types'

/** There for a screen reader alone, over cards: they have the names of the columns beside the values */
const unseen = css({
  _container: {
    '(max-width: 639.98px)': {
      clipPath: 'inset(50%)',
      h: '1px',
      minH: '0',
      overflow: 'hidden',
      p: '0',
      pos: 'absolute',
      w: '1px',
    },
  },
})

/** A bar over cards, with the checkbox of all of them */
const bar = css({
  _container: {
    '(max-width: 639.98px)': { display: 'flex', h: '48px', px: '16px' },
  },
})

const barCell = css({
  _container: {
    '(max-width: 639.98px)': { gap: '12px', pl: '0', w: '100%' },
  },
})

const barText = css({
  _container: { '(max-width: 639.98px)': { display: 'block' } },
})

/** Nothing sorts or filters over cards */
const noButton = css({
  _container: { '(max-width: 639.98px)': { display: 'none' } },
})

interface TableHeadProps<T> {
  actions: boolean
  cards: boolean
  className?: string
  columns: TableColumn<T>[]
  labels: Required<TableLabels>
  onSort: (sort: TableSort | null) => void
  /** All rows, and how many of them and of others are selected */
  select?: {
    all: boolean
    count: number
    disabled: boolean
    onChange: () => void
    some: boolean
  }
  sort: TableSort | null
  /** Whether it stays as the rows scroll */
  sticky: boolean
}

/** From the largest to the smallest, the other way around, and then as they were */
const nextSort = (key: string, now: TableSort['direction'] | undefined) =>
  now === 'asc'
    ? null
    : ({ key, direction: now === 'desc' ? 'asc' : 'desc' } as const)

export function TableHead<T>({
  actions,
  cards,
  className,
  columns,
  labels,
  onSort,
  select,
  sort,
  sticky,
}: TableHeadProps<T>) {
  const id = useId()

  return (
    <Box
      as="thead"
      className={clsx(cards && !select && unseen)}
      display="block"
      pos={sticky ? 'sticky' : 'relative'}
      role="rowgroup"
      selectors={{
        // The list of a filter is over the line around the table
        '&:has([aria-expanded=true])': { zIndex: 6 },
        // It covers that line, and has its own in place of it
        '&:has([aria-expanded=true])::after': {
          border: '1px solid var(--border, light-dark(#E6E6E9, #43434C))',
          borderBottom: 'none',
          borderRadius: '12px 12px 0 0',
          content: '""',
          inset: 0,
          pointerEvents: 'none',
          pos: 'absolute',
        },
      }}
      styleOrder={1}
      top="0"
      zIndex={4}
    >
      <Box
        alignItems="stretch"
        as="tr"
        bg="var(--tableHead, light-dark(#F4F4F6, #101015))"
        className={clsx(cards && select && bar, className)}
        color="var(--caption, light-dark(#595963, #D4D4D9))"
        display="grid"
        fontSize="12px"
        fontWeight="600"
        gridTemplateColumns="var(--tableColumns)"
        h="40px"
        letterSpacing="-0.01em"
        lineHeight="16px"
        role="row"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
      >
        {select && (
          <Box
            alignItems="center"
            as="th"
            bg="var(--tableHead, light-dark(#F4F4F6, #101015))"
            boxSizing="border-box"
            className={clsx(cards && barCell)}
            display="flex"
            fontWeight="inherit"
            p="0"
            pl="16px"
            role="columnheader"
            scope="col"
            selectors={{
              '[data-table-over] &': { left: 0, pos: 'sticky', zIndex: 1 },
            }}
            styleOrder={1}
          >
            <Checkbox
              aria-label={labels.selectAll}
              checked={select.all}
              disabled={select.disabled}
              id={id}
              indeterminate={select.some && !select.all}
              onChange={select.onChange}
            />
            {cards && (
              <>
                <Box
                  as="label"
                  className={barText}
                  color="var(--text, light-dark(#1B1B21, #FAFAFB))"
                  display="none"
                  flex="1"
                  fontSize="14px"
                  htmlFor={id}
                  letterSpacing="-0.02em"
                  lineHeight="20px"
                  minW="0"
                  py="14px"
                  selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                  styleOrder={1}
                  textAlign="start"
                >
                  {labels.selectAll}
                </Box>
                {select.count > 0 && (
                  <Box
                    as="span"
                    className={barText}
                    display="none"
                    flexShrink="0"
                    fontSize="14px"
                    fontWeight="400"
                    letterSpacing="-0.02em"
                    lineHeight="20px"
                    selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                    styleOrder={1}
                  >
                    {labels.selected(select.count)}
                  </Box>
                )}
              </>
            )}
          </Box>
        )}
        {columns.map((column, index) => {
          const { align = 'start', compare, filter, header, key } = column
          const name = nameOf(column)
          const sorts = !!compare || !!column.sortable
          const direction = sort?.key === key ? sort.direction : undefined
          const pressed = sorts || !!filter
          return (
            <Box
              key={key}
              alignItems="center"
              aria-label={pressed ? name : undefined}
              aria-sort={
                sorts
                  ? direction === 'desc'
                    ? 'descending'
                    : direction === 'asc'
                      ? 'ascending'
                      : 'none'
                  : undefined
              }
              as="th"
              bg="var(--tableHead, light-dark(#F4F4F6, #101015))"
              boxSizing="border-box"
              className={clsx(cards && unseen)}
              data-table-first={index === 0 || undefined}
              display="flex"
              fontWeight="inherit"
              justifyContent={align === 'end' ? 'flex-end' : 'flex-start'}
              minW="0"
              px={pressed ? '8px' : '16px'}
              py="0"
              role="columnheader"
              scope="col"
              selectors={{
                '[data-table-over] &[data-table-first]': {
                  left: 'var(--tableCheck)',
                  pos: 'sticky',
                  zIndex: 1,
                },
                '[data-table-pushed] &[data-table-first]': {
                  boxShadow:
                    'inset -1px 0 0 var(--border, light-dark(#E6E6E9, #43434C))',
                },
                '[data-table-pushed] &[data-table-first]::after': {
                  backgroundImage:
                    'linear-gradient(to right, light-dark(#1010151A, #0000006B), light-dark(#1010150F, #00000040) 4px, light-dark(#10101505, #00000014) 8px, transparent)',
                  bottom: 0,
                  content: '""',
                  left: '100%',
                  pointerEvents: 'none',
                  pos: 'absolute',
                  top: 0,
                  w: '12px',
                },
              }}
              styleOrder={1}
            >
              {pressed ? (
                <Box
                  className={clsx(cards && noButton)}
                  display="flex"
                  minW="0"
                  styleOrder={1}
                >
                  {sorts && (
                    <HeadButton
                      icon={
                        direction === 'desc' ? (
                          <IconChevronDown />
                        ) : direction === 'asc' ? (
                          <IconChevronUp />
                        ) : (
                          <IconChevronsUpDown />
                        )
                      }
                      on={!!direction}
                      onClick={() => onSort(nextSort(key, direction))}
                    >
                      {header}
                    </HeadButton>
                  )}
                  {filter && (
                    <HeadFilter filter={filter} labels={labels} name={name}>
                      {sorts ? undefined : header}
                    </HeadFilter>
                  )}
                </Box>
              ) : (
                <Box
                  as="span"
                  data-table-text
                  overflow="hidden"
                  styleOrder={1}
                  textOverflow="ellipsis"
                  whiteSpace="nowrap"
                >
                  {header}
                </Box>
              )}
            </Box>
          )
        })}
        {actions && (
          <Box
            aria-label={labels.actions}
            as="th"
            className={clsx(cards && unseen)}
            p="0"
            role="columnheader"
            scope="col"
            styleOrder={1}
          />
        )}
      </Box>
    </Box>
  )
}

/** Pixels from the start of the table to its first column */
export const checkRoom = (selectable: boolean) =>
  selectable ? `${CHECK}px` : '0px'
