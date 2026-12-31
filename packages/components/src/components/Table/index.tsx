'use client'

import { Box, css } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  type ForwardedRef,
  forwardRef,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { IconCircleAlert, IconPackage } from '../../utils/icons'
import { Button } from '../Button'
import { layOut } from './columns'
import { TableFoot } from './TableFoot'
import { TableFrame } from './TableFrame'
import { checkRoom, TableHead } from './TableHead'
import { TableRow } from './TableRow'
import { TableWait } from './TableWait'
import type {
  TableClassNames,
  TableColumn,
  TableLabels,
  TableNotice,
  TableSort,
} from './types'

export type {
  TableColumn,
  TableFilter,
  TableLabels,
  TableNotice,
  TableSort,
} from './types'

const LABELS: Required<TableLabels> = {
  actions: 'Actions',
  done: 'Done',
  filtered: (count) => `${count} chosen`,
  loading: 'Loading',
  retry: 'Try again',
  select: 'Select',
  selectAll: 'Select all',
  selected: (count) => `${count} selected`,
}

export interface TableProps<T> extends Omit<
  ComponentProps<'div'>,
  'children' | 'onSelect' | 'ref'
> {
  columns: TableColumn<T>[]
  rows: T[]
  /** Tells a row from the others */
  rowKey: (row: T) => string
  /** Where a row goes to. Its first column is the link, which is pressed anywhere in the row */
  rowHref?: (row: T) => string | undefined
  /** What draws the link of a row, such as the one of a router */
  linkAs?: ElementType
  /**
   * Called with the `href` of a row that is pressed to go there, and not to open it in a new tab.
   * `event.preventDefault()` keeps the browser from going there by itself
   */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void
  /** What is at the end of a row, such as an icon button that opens a menu */
  actions?: (row: T) => ReactNode
  /** 48px and 40px tall rows */
  size?: 'md' | 'sm'
  /** The column the rows are in the order of, for a controlled one. `null` is the order they are given in */
  sort?: TableSort | null
  defaultSort?: TableSort | null
  onSort?: (sort: TableSort | null) => void
  /** Whether rows can be selected, which they also can with `selected`, `defaultSelected` or `onSelect` */
  selectable?: boolean
  /** The keys of the rows that are selected, for a controlled one. Those of rows that are not there are kept */
  selected?: string[]
  defaultSelected?: string[]
  onSelect?: (selected: string[]) => void
  isRowSelectable?: (row: T) => boolean
  /** The line of totals: what is under each column by its `key` */
  footer?: Record<string, ReactNode>
  /** Without rows, there are gray bars in place of them. Rows that are there are dimmed, and cannot be pressed */
  loading?: boolean
  /** What it says without rows */
  empty?: TableNotice
  /** What it says in place of the rows where they could not be loaded */
  error?: TableNotice & { onRetry?: () => void }
  /** The most of it that is shown, in pixels or a CSS length. Its rows scroll under the header */
  height?: number | string
  /** What it is in less than 640px of room: a card for each row, or a table that scrolls sideways */
  narrow?: 'cards' | 'scroll'
  labels?: TableLabels
  classNames?: TableClassNames
  colors?: {
    primary?: string
    text?: string
    /** Headers, names in a card and second lines */
    caption?: string
    border?: string
    background?: string
    /** Under the header and the totals */
    headBackground?: string
    /** Under a header that sorts or filters, under the mouse */
    headHover?: string
    /** Under a row that goes somewhere, under the mouse */
    hover?: string
    selected?: string
    selectedHover?: string
  }
}

const EMPTY: TableNotice = { title: 'Nothing to show' }

/** `null` is a sort as well */
const given = <T,>(value: T | undefined, inner: T) =>
  value === undefined ? inner : value

function TableOf<T>(
  {
    columns,
    rows,
    rowKey,
    rowHref,
    linkAs = 'a',
    onNavigate,
    actions,
    size = 'md',
    sort: sortProp,
    defaultSort = null,
    onSort,
    selectable: selectableProp = false,
    selected: selectedProp,
    defaultSelected = [],
    onSelect,
    isRowSelectable = () => true,
    footer,
    loading = false,
    empty = EMPTY,
    error,
    height,
    narrow = 'cards',
    labels: labelsProp,
    classNames,
    colors,
    className,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    ...props
  }: TableProps<T>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const [innerSort, setInnerSort] = useState(defaultSort)
  const [innerSelected, setInnerSelected] = useState(defaultSelected)
  const sort = given(sortProp, innerSort)
  const selected = selectedProp ?? innerSelected
  const selectable =
    selectableProp || !!selectedProp || !!onSelect || defaultSelected.length > 0
  const labels = { ...LABELS, ...labelsProp }
  const cards = narrow === 'cards'
  const small = size === 'sm'
  const waiting = loading && rows.length === 0
  const notice = error ?? (rows.length === 0 && !loading ? empty : undefined)
  const listed = notice || waiting ? [] : rows

  const compare = columns.find(({ key }) => key === sort?.key)?.compare
  const ordered =
    sort && compare
      ? listed.toSorted((a, b) =>
          sort.direction === 'asc' ? compare(a, b) : compare(b, a),
        )
      : listed

  const selectableKeys = selectable
    ? listed.filter((row) => isRowSelectable(row)).map((row) => rowKey(row))
    : []
  const chosen = new Set(selected)
  const chosenHere = selectableKeys.filter((key) => chosen.has(key))
  const all =
    selectableKeys.length > 0 && chosenHere.length === selectableKeys.length

  const select = (next: string[]) => {
    setInnerSelected(next)
    onSelect?.(next)
  }
  const selectAll = () => {
    const here = new Set(selectableKeys)
    const others = selected.filter((key) => !here.has(key))
    select(all ? others : [...others, ...selectableKeys])
  }

  const layout = layOut(columns, selectable, !!actions)

  return (
    <Box
      ref={ref}
      className={className}
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      containerType="inline-size"
      fontSize="14px"
      isolation="isolate"
      letterSpacing="-0.02em"
      lineHeight="20px"
      pos="relative"
      selectors={{
        // A menu or a tooltip in it is over what is after it on the page
        '&:has([aria-expanded=true], [data-table-tip])': { zIndex: 1 },
        '&:lang(ja)': { letterSpacing: '0' },
      }}
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        // Those of the theme belong to its own `primary`
        primaryBg: colors?.primary && 'initial',
        primaryFocus: colors?.primary && 'initial',
        primaryHover: colors?.primary && 'initial',
        secondary: colors?.primary && 'initial',
        text: colors?.text,
        caption: colors?.caption,
        border: colors?.border,
        tableBackground: colors?.background,
        tableHead: colors?.headBackground,
        tableHeadHover: colors?.headHover,
        tableHover: colors?.hover,
        tableSelected: colors?.selected,
        tableSelectedHover: colors?.selectedHover,
        tableColumns: layout.template,
        tableCheck: checkRoom(selectable),
        tableWidth: `${layout.width}px`,
      }}
      w="100%"
      {...props}
    >
      <TableFrame
        footed={!!footer && !notice && !waiting}
        frozen={layout.frozen}
        height={height}
      >
        <Box
          aria-busy={loading || undefined}
          aria-describedby={ariaDescribedBy}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          as="table"
          className={clsx(cards && narrowTable, classNames?.table)}
          display="block"
          minW="var(--tableWidth)"
          role="table"
          styleOrder={1}
          w="100%"
        >
          <TableHead
            actions={!!actions}
            cards={cards}
            className={classNames?.head}
            columns={columns}
            labels={labels}
            onSort={(next) => {
              setInnerSort(next)
              onSort?.(next)
            }}
            select={
              selectable
                ? {
                    all,
                    count: selected.length,
                    disabled: loading || selectableKeys.length === 0,
                    onChange: selectAll,
                    some: chosenHere.length > 0,
                  }
                : undefined
            }
            sort={sort}
            sticky={height !== undefined}
          />
          {waiting && !error ? (
            <TableWait
              actions={!!actions}
              cards={cards}
              columns={columns}
              selectable={selectable}
              small={small}
            />
          ) : (
            <Box
              ref={(body: HTMLElement | null) => {
                // React 18 has no property for it
                body?.toggleAttribute('inert', loading)
              }}
              _motionReduce={{ transition: 'none' }}
              as="tbody"
              display="block"
              opacity={loading ? 0.5 : 1}
              role="rowgroup"
              styleOrder={1}
              transition="opacity 150ms"
            >
              {ordered.map((row) => {
                const key = rowKey(row)
                return (
                  <TableRow
                    key={key}
                    actions={actions}
                    cards={cards}
                    classNames={classNames}
                    columns={columns}
                    href={rowHref?.(row)}
                    labels={labels}
                    linkAs={linkAs}
                    onNavigate={onNavigate}
                    row={row}
                    select={
                      selectable
                        ? {
                            checked: chosen.has(key),
                            disabled: !isRowSelectable(row),
                            onChange: () =>
                              select(
                                chosen.has(key)
                                  ? selected.filter((one) => one !== key)
                                  : [...selected, key],
                              ),
                          }
                        : undefined
                    }
                    small={small}
                  />
                )
              })}
              {notice && (
                <Box
                  as="tr"
                  borderTop="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
                  boxSizing="border-box"
                  className={clsx(cards && !selectable && noLine)}
                  display="flex"
                  minH="240px"
                  role="row"
                  styleOrder={1}
                >
                  <Box
                    alignItems="center"
                    aria-colspan={
                      columns.length + (selectable ? 1 : 0) + (actions ? 1 : 0)
                    }
                    as="td"
                    boxSizing="border-box"
                    display="flex"
                    flex="1"
                    flexDir="column"
                    gap="16px"
                    justifyContent="center"
                    // In the middle of what is shown of a table that is wider
                    left="0"
                    maxW="100cqi"
                    p="16px"
                    pos="sticky"
                    role="cell"
                    styleOrder={1}
                    textAlign="center"
                  >
                    <Box
                      display="grid"
                      gap="4px"
                      justifyItems="center"
                      role={error ? 'alert' : undefined}
                      styleOrder={1}
                    >
                      <Box
                        color={
                          error
                            ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                            : 'var(--inputIcon, light-dark(#75757F, #93939B))'
                        }
                        display="flex"
                        mb="4px"
                        styleOrder={1}
                      >
                        {notice.icon ??
                          (error ? (
                            <IconCircleAlert size={24} />
                          ) : (
                            <IconPackage size={24} />
                          ))}
                      </Box>
                      <Box
                        fontWeight="600"
                        overflowWrap="anywhere"
                        selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
                        styleOrder={1}
                        wordBreak="keep-all"
                      >
                        {notice.title}
                      </Box>
                      {notice.description !== undefined && (
                        <Box
                          color="var(--caption, light-dark(#595963, #D4D4D9))"
                          overflowWrap="anywhere"
                          selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
                          styleOrder={1}
                          wordBreak="keep-all"
                        >
                          {notice.description}
                        </Box>
                      )}
                    </Box>
                    {error?.onRetry && (
                      <Button
                        loading={loading}
                        onClick={error.onRetry}
                        size="sm"
                      >
                        {labels.retry}
                      </Button>
                    )}
                  </Box>
                </Box>
              )}
            </Box>
          )}
          {footer && !notice && !waiting && (
            <TableFoot
              actions={!!actions}
              cards={cards}
              className={classNames?.footer}
              columns={columns}
              footer={footer}
              selectable={selectable}
              small={small}
            />
          )}
        </Box>
      </TableFrame>
      <Box
        clipPath="inset(50%)"
        h="1px"
        overflow="hidden"
        pos="absolute"
        role="status"
        styleOrder={1}
        w="1px"
      >
        {loading ? labels.loading : ''}
      </Box>
    </Box>
  )
}

const noLine = css({
  _container: { '(max-width: 639.98px)': { borderTop: 'none' } },
})

/** Cards are as wide as the room there is */
const narrowTable = css({
  _container: { '(max-width: 639.98px)': { minW: '0' } },
})

/** Rows of values under the names of their columns. It turns to a card for each row where there is little room for it */
export const Table = forwardRef(TableOf) as <T>(
  props: RefAttributes<HTMLDivElement> & TableProps<T>,
) => ReactElement | null
