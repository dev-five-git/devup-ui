'use client'

import { Box, Button, Flex, Input } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react'

import { mergeRefs } from '../../utils/dom'
import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
} from '../../utils/icons'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { clampPage, FEWER_PAGES, MANY_PAGES, PAGES, pagesAround } from './pages'

type PaginationVariant = 'square' | 'circle' | 'clear'

export interface PaginationProps extends Omit<
  ComponentProps<'nav'>,
  'children' | 'onChange'
> {
  /** How many pages there are */
  totalPages: number
  /** The current page, from 1, for a controlled pagination */
  page?: number
  /** The page shown at first, for an uncontrolled pagination */
  defaultPage?: number
  /** Called with the page the user moves to */
  onPageChange?: (page: number) => void
  /** Whether to move with page numbers, or by typing the page into a field */
  type?: 'pages' | 'input'
  variant?: PaginationVariant
  /** Whether the user cannot move */
  disabled?: boolean
  /** The accessible names of the arrows and of the field */
  labels?: Partial<Record<keyof typeof CHEVRONS | 'input', string>>
  /** The accessible name of a page number */
  getPageLabel?: (page: number) => string
  classNames?: {
    list?: string
    button?: string
    input?: string
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    text?: string
    border?: string
    caption?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    primaryBackground?: string
    primaryFocus?: string
    selectedBackground?: string
  }
}

const CHEVRONS = {
  previous: IconChevronLeft,
  next: IconChevronRight,
  first: IconChevronsLeft,
  last: IconChevronsRight,
}

const LABELS: Record<keyof typeof CHEVRONS | 'input', string> = {
  first: 'First page',
  previous: 'Previous page',
  next: 'Next page',
  last: 'Last page',
  input: 'Page',
}

const defaultPageLabel = (page: number) => `Page ${page}`

/** Moves between pages with arrows around page numbers or a field for the page, in a `navigation` landmark */
export const Pagination = forwardRef<HTMLElement, PaginationProps>(
  function Pagination(
    {
      totalPages: totalPagesProp,
      page: pageProp,
      defaultPage = 1,
      onPageChange,
      type = 'pages',
      variant = 'square',
      disabled = false,
      labels,
      getPageLabel = defaultPageLabel,
      classNames,
      colors,
      'aria-label': ariaLabel = 'Pagination',
      ...props
    },
    ref,
  ) {
    const totalPages = Math.max(Math.floor(totalPagesProp) || 1, 1)
    const [innerPage, setInnerPage] = useState(defaultPage)
    const page = clampPage(pageProp ?? innerPage, totalPages)
    // What has gone for want of room: nothing, the outer numbers, or the ends too
    const [gone, setGone] = useState<0 | 1 | 2>(0)
    const navRef = useRef<HTMLElement>(null)
    const listRef = useRef<HTMLUListElement>(null)

    const goTo = (next: number) => {
      if (next === page) return
      setInnerPage(next)
      onPageChange?.(next)
    }

    // Shows fewer numbers where all of them do not fit even close together, and
    // no buttons for the ends where those do not fit either
    useBrowserLayoutEffect(() => {
      const nav = navRef.current
      const list = listRef.current
      if (!nav || !list || type !== 'pages') return
      const fit = () => {
        const [extras, ends] = ['extra', 'end'].map((name) => [
          ...list.querySelectorAll<HTMLElement>(`[data-${name}]`),
        ])
        const display = (items: HTMLElement[], value: string) => {
          for (const item of items) item.style.display = value
        }
        const overflows = () => list.scrollWidth > list.clientWidth
        display([...extras, ...ends], 'block')
        const narrow = overflows()
        if (narrow) display(extras, 'none')
        setGone(narrow ? (overflows() ? 2 : 1) : 0)
        display([...extras, ...ends], '')
      }
      fit()
      if (typeof ResizeObserver === 'undefined') return
      // The parent too: where the navigation hugs its numbers, only the parent grows
      const observer = new ResizeObserver(fit)
      for (const element of [nav.parentElement, nav, list]) {
        if (element) observer.observe(element)
      }
      return () => observer.disconnect()
    }, [page, totalPages, type, variant])

    const arrow = (to: keyof typeof CHEVRONS, target: number) => {
      const Chevron = CHEVRONS[to]
      return (
        <PageButton
          aria-label={labels?.[to] ?? LABELS[to]}
          arrow
          className={classNames?.button}
          disabled={disabled || target === page}
          onClick={() => goTo(target)}
          variant={variant}
        >
          <Chevron />
        </PageButton>
      )
    }
    const many = type === 'pages' && totalPages > MANY_PAGES
    const fewer = pagesAround(page, totalPages, FEWER_PAGES)

    return (
      <Box
        ref={mergeRefs(ref, navRef)}
        aria-label={ariaLabel}
        as="nav"
        maxW="100%"
        minW="0"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          text: colors?.text,
          border: colors?.border,
          caption: colors?.caption,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          primaryBackground: colors?.primaryBackground,
          primaryFocus: colors?.primaryFocus,
          selectedBackground: colors?.selectedBackground,
        }}
        {...props}
      >
        <Flex
          ref={listRef}
          alignItems="center"
          as="ul"
          className={classNames?.list}
          gap={variant === 'clear' && type === 'pages' ? '2px' : '4px'}
          listStyle="none"
          m="0"
          maxW="100%"
          p="0"
          styleOrder={1}
          w="fit-content"
        >
          {many && (
            <Item end first hidden={gone === 2}>
              {arrow('first', 1)}
            </Item>
          )}
          <Item
            first={!many || gone === 2}
            tight={variant === 'clear' && type === 'pages'}
          >
            {arrow('previous', Math.max(page - 1, 1))}
          </Item>
          {type === 'pages' ? (
            pagesAround(page, totalPages, PAGES).map((item) => (
              <Item
                key={item}
                extra={!fewer.includes(item)}
                hidden={gone > 0 && !fewer.includes(item)}
                tight={variant === 'clear'}
              >
                <PageButton
                  aria-current={item === page ? 'page' : undefined}
                  aria-label={getPageLabel(item)}
                  className={classNames?.button}
                  disabled={disabled}
                  onClick={() => goTo(item)}
                  variant={variant}
                >
                  {item}
                </PageButton>
              </Item>
            ))
          ) : (
            <PageField
              className={classNames?.input}
              disabled={disabled}
              label={labels?.input ?? LABELS.input}
              onPage={(next) => goTo(clampPage(next, totalPages))}
              page={page}
              totalPages={totalPages}
            />
          )}
          <Item tight={variant === 'clear' && type === 'pages'}>
            {arrow('next', Math.min(page + 1, totalPages))}
          </Item>
          {many && (
            <Item end hidden={gone === 2} tight={variant === 'clear'}>
              {arrow('last', totalPages)}
            </Item>
          )}
        </Flex>
      </Box>
    )
  },
)

/** One place in the row, after a gap that closes from 10px to the 4px of the row before anything else gives way */
function Item({
  children,
  end = false,
  extra = false,
  first = false,
  hidden = false,
  tight = false,
}: {
  children: ReactNode
  /** Whether it goes where the row is too narrow without the extra ones */
  end?: boolean
  /** Whether it goes where the row is narrow */
  extra?: boolean
  /** Whether it starts the row, without a gap */
  first?: boolean
  hidden?: boolean
  /** Whether it keeps to the gap of the row */
  tight?: boolean
}) {
  return (
    // The grid is inside: `reset-css` puts an empty box at the start of each `li`
    // of a `nav`, which would take a cell
    <Box
      as="li"
      data-end={end || undefined}
      data-extra={extra || undefined}
      display={hidden ? 'none' : 'block'}
      styleOrder={1}
    >
      <Box
        display="grid"
        gridTemplateColumns={
          first || tight ? 'max-content' : 'minmax(0, 6px) max-content'
        }
        styleOrder={1}
      >
        <Flex gridColumn="-2 / -1" styleOrder={1}>
          {children}
        </Flex>
      </Box>
    </Box>
  )
}

/** An arrow or a page number */
function PageButton({
  arrow = false,
  className,
  variant,
  ...props
}: ComponentProps<'button'> & {
  arrow?: boolean
  variant: PaginationVariant
}) {
  const clear = variant === 'clear'
  const selected = props['aria-current'] === 'page'

  return (
    <Button
      _disabled={{
        bg: clear
          ? 'transparent'
          : 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
        borderColor: clear
          ? 'transparent'
          : 'var(--border, light-dark(#E6E6E9, #43434C))',
        color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _hover={
        !props.disabled &&
        !selected && {
          bg: clear
            ? 'var(--selectedBackground, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
            : 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
          borderColor: clear
            ? 'transparent'
            : 'var(--selectedBackground, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
          color: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
        }
      }
      alignItems="center"
      bg={
        selected
          ? clear
            ? 'var(--primary, #634AF8)'
            : 'var(--selectedBackground, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
          : clear
            ? 'transparent'
            : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
      }
      border="1px solid transparent"
      borderColor={
        selected || clear
          ? 'transparent'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius={variant === 'circle' ? '100px' : '8px'}
      boxSizing="border-box"
      className={clsx(pageFont, className)}
      color={
        selected
          ? clear
            ? '#FFFFFF'
            : 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : clear && arrow
            ? 'var(--caption, light-dark(#595963, #D4D4D9))'
            : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      display="flex"
      fontSize={selected ? '15px' : '14px'}
      fontWeight={selected ? 900 : 600}
      h="30px"
      justifyContent="center"
      letterSpacing="-0.02em"
      lineHeight="1.2"
      minW="30px"
      // A selected number of two digits keeps to 30px, so nothing after it moves
      px={selected ? '4px' : '5px'}
      py="0"
      styleOrder={1}
      type="button"
      {...props}
    />
  )
}

/** The field for the page and the number of pages after it */
function PageField({
  className,
  disabled,
  label,
  onPage,
  page,
  totalPages,
}: {
  className?: string
  disabled: boolean
  label: string
  onPage: (page: number) => void
  page: number
  totalPages: number
}) {
  const totalId = useId()
  /** What the user has typed since the last move */
  const [draft, setDraft] = useState<string>()

  const move = () => {
    if (draft === undefined) return
    setDraft(undefined)
    const next = draft.trim() ? Number(draft) : Number.NaN
    // What is no number leaves the page as it is
    if (!Number.isNaN(next)) onPage(next)
  }

  return (
    <>
      <Item>
        <Input
          _disabled={{
            bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
            color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
          }}
          _focus={{
            borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
            outline: 'none',
          }}
          aria-describedby={totalId}
          aria-label={label}
          autoComplete="off"
          bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
          borderRadius="8px"
          boxSizing="border-box"
          className={clsx(pageFont, iosText, className)}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          disabled={disabled}
          fontSize="14px"
          h="40px"
          inputMode="numeric"
          letterSpacing="-0.02em"
          lineHeight="1.2"
          onBlur={move}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            // Enter would submit the form around it
            event.preventDefault()
            move()
          }}
          px="11px"
          py="0"
          styleOrder={1}
          textAlign="center"
          type="text"
          value={draft ?? page}
          w="60px"
        />
      </Item>
      <Item>
        <Box
          as="span"
          color="var(--caption, light-dark(#595963, #D4D4D9))"
          fontSize="16px"
          id={totalId}
          letterSpacing="-0.01em"
          lineHeight="24px"
          styleOrder={1}
          whiteSpace="nowrap"
        >
          / {totalPages}
        </Box>
      </Item>
    </>
  )
}
