'use client'

import { Box, css } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  type MouseEvent,
  type ReactNode,
  useId,
} from 'react'

import { clsx } from '../../utils/clsx'
import { Checkbox } from '../Checkbox'
import {
  nameOf,
  type TableClassNames,
  type TableColumn,
  type TableLabels,
} from './types'

const cardRow = css({
  _container: {
    '(max-width: 639.98px)': {
      alignItems: 'start',
      minH: '0',
      p: '15px 16px 16px',
      rowGap: '4px',
    },
  },
})

const plainColumns = css({
  _container: {
    '(max-width: 639.98px)': {
      gridTemplateColumns: 'minmax(0, 1fr) auto',
    },
  },
})

const checkedColumns = css({
  _container: {
    '(max-width: 639.98px)': {
      gridTemplateColumns: '32px minmax(0, 1fr) auto',
    },
  },
})

/** Without a bar over it, there is no line there but the one around the table */
const firstCard = css({
  _container: {
    '(max-width: 639.98px)': {
      selectors: { '&:first-child': { borderTop: 'none', pt: '16px' } },
    },
  },
})

const cardCheck = css({
  _container: {
    '(max-width: 639.98px)': {
      gridColumn: '1',
      gridRow: '1',
      h: '32px',
      pl: '0',
    },
  },
})

const cardTitle = css({
  _container: {
    '(max-width: 639.98px)': {
      gridColumn: 'span 1',
      gridRow: '1',
      justifyContent: 'flex-start',
      mb: '4px',
      minH: '32px',
      p: '0',
    },
  },
})

const cardValue = css({
  _container: {
    '(max-width: 639.98px)': {
      alignItems: 'flex-start',
      fontSize: '14px',
      gap: '16px',
      justifyContent: 'flex-start',
      p: '0',
      selectors: {
        '&::before': {
          color: 'var(--caption, light-dark(#595963, #D4D4D9))',
          content: 'attr(data-label)',
          flexShrink: 0,
          fontWeight: 400,
          overflowWrap: 'anywhere',
          textAlign: 'start',
          w: '88px',
          wordBreak: 'keep-all',
        },
        '&:lang(ja)::before': { wordBreak: 'normal' },
      },
    },
  },
})

const across = css({
  _container: { '(max-width: 639.98px)': { gridColumn: '1 / -1' } },
})

const besideCheck = css({
  _container: { '(max-width: 639.98px)': { gridColumn: '2 / -1' } },
})

const cardActions = css({
  _container: {
    '(max-width: 639.98px)': {
      gridColumn: '-2',
      gridRow: '1',
      h: '32px',
      p: '0 0 0 8px',
    },
  },
})

/** A card has room for all of a text */
const cardText = css({
  _container: {
    '(max-width: 639.98px)': {
      overflowWrap: 'anywhere',
      textAlign: 'start',
      whiteSpace: 'normal',
      selectors: { '&:lang(ja)': { wordBreak: 'normal' } },
      wordBreak: 'keep-all',
    },
  },
})

/** Whether it is written, and not something of its own such as a button */
const isText = (content: ReactNode) =>
  typeof content === 'string' ||
  typeof content === 'number' ||
  typeof content === 'bigint'

const isEmpty = (content: ReactNode) =>
  content === undefined ||
  content === null ||
  content === '' ||
  typeof content === 'boolean'

/** What does something by itself as it is pressed */
const PRESSED =
  'a, button, input, label, select, summary, textarea, [role], [tabindex]'

/** Presses the link of a row for what is in the row and does nothing by itself, with the keys that are held */
function pressLink(event: MouseEvent<HTMLElement>) {
  const { currentTarget: row, target } = event
  if (event.defaultPrevented || !(target instanceof Element)) return
  const own = target.closest(PRESSED)
  // What is in a popup of the row may be elsewhere on the page. The row and its cells have a role as well
  if (!own || !row.contains(own) || own.hasAttribute('data-table-own')) return
  if (own !== row && own.parentElement !== row) return
  const { altKey, ctrlKey, metaKey, shiftKey } = event
  row.querySelector('[data-table-link]')?.dispatchEvent(
    new window.MouseEvent('click', {
      altKey,
      bubbles: true,
      cancelable: true,
      ctrlKey,
      metaKey,
      shiftKey,
    }),
  )
}

interface CellTextProps extends ComponentProps<'a'> {
  as: ElementType
  cards: boolean
  empty: boolean
}

/** A line of text, which is cut off where it is too long. With `href` it is the link of its row */
function CellText({ as, cards, empty, ...props }: CellTextProps) {
  const linked = props.href !== undefined
  return (
    <Box
      _after={
        // Pressed anywhere in the row. What does something by itself is over it
        linked && { content: '""', inset: 0, pos: 'absolute' }
      }
      as={as}
      className={clsx(cards && cardText)}
      color={
        empty
          ? 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
          : 'inherit'
      }
      data-table-link={linked || undefined}
      data-table-text
      display="block"
      outline="none"
      overflow="hidden"
      styleOrder={1}
      textDecoration="none"
      textOverflow="ellipsis"
      whiteSpace="nowrap"
      {...props}
    />
  )
}

interface TableRowProps<T> {
  actions?: (row: T) => ReactNode
  cards: boolean
  classNames?: TableClassNames
  columns: TableColumn<T>[]
  href?: string
  labels: Required<TableLabels>
  linkAs: ElementType
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void
  row: T
  select?: { checked: boolean; disabled: boolean; onChange: () => void }
  small: boolean
}

export function TableRow<T>({
  actions,
  cards,
  classNames,
  columns,
  href,
  labels,
  linkAs,
  onNavigate,
  row,
  select,
  small,
}: TableRowProps<T>) {
  const id = useId()
  const linked = href !== undefined
  const checked = !!select?.checked

  return (
    <Box
      _media={{
        // A touch leaves hover behind
        '(hover: hover)': {
          selectors: {
            '&:hover': linked && {
              bg: checked
                ? 'var(--tableSelectedHover, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
                : 'var(--tableHover, light-dark(#FAFAFB, #2A2A32))',
            },
            '[data-table-over] &:hover > [data-table-frozen]::before':
              linked && {
                bg: checked
                  ? 'var(--tableSelectedHover, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
                  : 'var(--tableHover, light-dark(#FAFAFB, #2A2A32))',
              },
          },
        },
        '(hover: none)': {
          _active: linked &&
            !checked && {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
        },
      }}
      _motionReduce={{ transition: 'none' }}
      as="tr"
      bg={
        checked
          ? 'var(--tableSelected, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
          : 'transparent'
      }
      borderTop="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      boxSizing="border-box"
      className={clsx(
        cards && cardRow,
        cards && (select ? checkedColumns : plainColumns),
        cards && !select && firstCard,
        classNames?.row,
      )}
      cursor={linked ? 'pointer' : undefined}
      data-selected={checked || undefined}
      display="grid"
      gridTemplateColumns="var(--tableColumns)"
      minH={small ? '40px' : '48px'}
      onClick={linked ? pressLink : undefined}
      pos="relative"
      role="row"
      selectors={{
        // The link is of the whole row, and so is its ring
        '&:has([data-table-link]:focus-visible)::after': {
          border:
            '2px solid var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
          content: '""',
          // Within the line around the table
          inset: '0 1px',
          pointerEvents: 'none',
          pos: 'absolute',
          zIndex: 3,
        },
      }}
      styleOrder={1}
      transition="background-color 150ms"
    >
      {select && (
        <Box
          alignItems="center"
          as="td"
          boxSizing="border-box"
          className={clsx(cards && cardCheck)}
          data-table-frozen
          data-table-own
          display="flex"
          p="0"
          pl="16px"
          pos="relative"
          role="cell"
          selectors={{
            '[data-table-over] &': {
              bg: 'var(--tableBackground, var(--containerBackground, light-dark(#FFFFFF, #1B1B21)))',
              left: 0,
              pos: 'sticky',
            },
            '[data-table-over] &::before': {
              bg: checked
                ? 'var(--tableSelected, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
                : 'transparent',
              content: '""',
              inset: 0,
              pos: 'absolute',
              transition: 'background-color 150ms',
              zIndex: -1,
            },
          }}
          styleOrder={1}
          // Over the link of the row
          zIndex={1}
        >
          <Checkbox
            aria-label={labels.select}
            aria-labelledby={`${id}check ${id}name`}
            checked={checked}
            disabled={select.disabled}
            id={`${id}check`}
            onChange={select.onChange}
          />
        </Box>
      )}
      {columns.map((column, index) => {
        const { align = 'start', cell, key, note } = column
        const first = index === 0
        const content = cell
          ? cell(row)
          : ((row as Record<string, unknown>)[key] as ReactNode)
        const below = note?.(row)
        const empty = isEmpty(content)
        const text = (
          <CellText
            as={first && linked ? linkAs : 'span'}
            cards={cards}
            empty={empty}
            href={first ? href : undefined}
            id={first ? `${id}name` : undefined}
            onClick={
              first && linked
                ? (event) => {
                    const { altKey, ctrlKey, metaKey, shiftKey } = event
                    if (altKey || ctrlKey || metaKey || shiftKey) return
                    onNavigate?.(href, event)
                  }
                : undefined
            }
          >
            {empty ? '-' : content}
          </CellText>
        )
        // What is not text has a size of its own, and is not cut off
        const body = empty || isText(content) || first ? text : content
        return (
          <Box
            key={key}
            alignItems="center"
            as={first ? 'th' : 'td'}
            boxSizing="border-box"
            className={clsx(
              cards && (first ? cardTitle : cardValue),
              cards && !first && (select ? besideCheck : across),
              classNames?.cell,
            )}
            data-label={cards && !first ? nameOf(column) : undefined}
            data-table-first={first || undefined}
            data-table-frozen={first || undefined}
            display="flex"
            fontWeight={first ? 600 : 400}
            justifyContent={align === 'end' ? 'flex-end' : 'flex-start'}
            minW="0"
            // Under the link of the row, but for what does something by itself
            pointerEvents={linked && !first ? 'none' : undefined}
            pos={first ? undefined : 'relative'}
            px="16px"
            py="4px"
            role={first ? 'rowheader' : 'cell'}
            scope={first ? 'row' : undefined}
            selectors={{
              '& > :not([data-table-text], [data-table-lines])': {
                pointerEvents: 'auto',
              },
              '& > [data-table-lines] > :not([data-table-text])': {
                pointerEvents: 'auto',
              },
              // The list of a menu in it is over the rows after it, and over the header
              '&:has([aria-expanded=true])': { zIndex: 6 },
              '[data-table-over] &[data-table-first]': {
                bg: 'var(--tableBackground, var(--containerBackground, light-dark(#FFFFFF, #1B1B21)))',
                left: 'var(--tableCheck)',
                pos: 'sticky',
                zIndex: 1,
              },
              '[data-table-over] &[data-table-first]::before': {
                bg: checked
                  ? 'var(--tableSelected, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
                  : 'transparent',
                content: '""',
                inset: 0,
                pos: 'absolute',
                transition: 'background-color 150ms',
                zIndex: -1,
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
                // Over the line between two rows as well
                top: '-1px',
                w: '12px',
              },
            }}
            styleOrder={1}
            textAlign={align}
          >
            {isEmpty(below) ? (
              body
            ) : (
              <Box
                data-table-lines
                display="grid"
                gap="2px"
                gridTemplateColumns="minmax(0, 1fr)"
                minW="0"
                styleOrder={1}
              >
                {body}
                <Box
                  as="span"
                  className={clsx(cards && cardText)}
                  color="var(--caption, light-dark(#595963, #D4D4D9))"
                  data-table-text
                  display="block"
                  fontSize="12px"
                  fontWeight="400"
                  letterSpacing="-0.01em"
                  lineHeight="16px"
                  overflow="hidden"
                  selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                  styleOrder={1}
                  textOverflow="ellipsis"
                  whiteSpace="nowrap"
                >
                  {below}
                </Box>
              </Box>
            )}
          </Box>
        )
      })}
      {actions && (
        <Box
          alignItems="center"
          as="td"
          boxSizing="border-box"
          className={clsx(cards && cardActions)}
          data-table-own
          display="flex"
          justifyContent="center"
          p="0"
          pos="relative"
          role="cell"
          selectors={{ '&:has([aria-expanded=true])': { zIndex: 6 } }}
          styleOrder={1}
        >
          {actions(row)}
        </Box>
      )}
    </Box>
  )
}
