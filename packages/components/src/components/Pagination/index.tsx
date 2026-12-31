'use client'

import { Box, Button, Flex, Input } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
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
import {
  clampPage,
  FEWER_PAGES,
  MANY_PAGES,
  PAGES,
  pagesAround,
  pagesWithEnds,
} from './pages'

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
  /** How the first and the last page are reached: with buttons where there are many pages, or with their numbers, always there with `…` before the others */
  ends?: 'buttons' | 'numbers'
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
    /** Under the mouse */
    primaryBackground?: string
    primaryFocus?: string
    /** Under the page the user is on, `primary` without it */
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
      ends = 'buttons',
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
    }, [ends, page, totalPages, type, variant])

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
    const many =
      type === 'pages' && ends === 'buttons' && totalPages > MANY_PAGES
    const items =
      ends === 'numbers'
        ? pagesWithEnds(page, totalPages)
        : pagesAround(page, totalPages, PAGES)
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
          onPrimary:
            (colors?.primary ?? colors?.selectedBackground) && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          text: colors?.text,
          border: colors?.border,
          caption: colors?.caption,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          containerHover: colors?.primaryBackground,
          // Those of the theme belong to its own `primary`
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          pageBackground: colors?.inputBackground,
          pageSelected: colors?.selectedBackground,
        }}
        {...props}
      >
        <Flex
          ref={listRef}
          alignItems="center"
          as="ul"
          className={classNames?.list}
          gap={type === 'pages' ? '4px' : '8px'}
          listStyle="none"
          m="0"
          maxW="100%"
          p="0"
          styleOrder={1}
          w="fit-content"
        >
          {many && (
            <Item end hidden={gone === 2}>
              {arrow('first', 1)}
            </Item>
          )}
          <Item>{arrow('previous', Math.max(page - 1, 1))}</Item>
          {type === 'pages' ? (
            items.map((item) =>
              typeof item === 'string' ? (
                <Item key={item} extra hidden={gone > 0}>
                  <Ellipsis disabled={disabled} />
                </Item>
              ) : (
                <Item
                  key={item}
                  extra={!fewer.includes(item)}
                  hidden={gone > 0 && !fewer.includes(item)}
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
              ),
            )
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
          <Item>{arrow('next', Math.min(page + 1, totalPages))}</Item>
          {many && (
            <Item end hidden={gone === 2}>
              {arrow('last', totalPages)}
            </Item>
          )}
        </Flex>
      </Box>
    )
  },
)

/** One place in the row */
function Item({
  children,
  end = false,
  extra = false,
  hidden = false,
}: {
  children: ReactNode
  /** Whether it goes where the row is too narrow without the extra ones */
  end?: boolean
  /** Whether it goes where the row is narrow */
  extra?: boolean
  hidden?: boolean
}) {
  return (
    // The row is inside: `reset-css` puts an empty box at the start of each `li` of a `nav`, as tall as a line
    <Box
      as="li"
      data-end={end || undefined}
      data-extra={extra || undefined}
      display={hidden ? 'none' : 'block'}
      flexShrink="0"
      lineHeight="0"
      styleOrder={1}
    >
      <Flex styleOrder={1}>{children}</Flex>
    </Box>
  )
}

/** Stands for the numbers that are left out */
function Ellipsis({ disabled }: { disabled: boolean }) {
  return (
    <Box
      aria-hidden="true"
      as="span"
      className={pageFont}
      color={
        disabled
          ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
          : 'var(--caption, light-dark(#595963, #D4D4D9))'
      }
      fontSize="14px"
      lineHeight="32px"
      styleOrder={1}
      textAlign="center"
      w="32px"
    >
      …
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
  const plain = arrow || variant === 'clear'
  const selected = props['aria-current'] === 'page'
  const filled = selected && !plain

  return (
    <Button
      _active={
        !props.disabled &&
        !selected && {
          bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
        }
      }
      _disabled={{
        bg: selected
          ? 'var(--border, light-dark(#E6E6E9, #43434C))'
          : plain
            ? 'transparent'
            : 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
        color: selected
          ? 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
          : 'var(--inputDisabledText, light-dark(#93939B, #595963))',
        cursor: 'not-allowed',
      }}
      _focusVisible={
        filled
          ? {
              // Its own color hides one that is next to it
              outline:
                '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
              outlineOffset: '2px',
            }
          : {
              borderColor:
                'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              boxShadow:
                '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // Shadows are not drawn in forced colors, where this one is
              outline: '2px solid transparent',
            }
      }
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:active, :disabled)': !selected && {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
          },
        },
      }}
      _motionReduce={{ transition: 'none' }}
      alignItems="center"
      bg={
        filled
          ? 'var(--pageSelected, var(--primary, #634AF8))'
          : selected
            ? 'var(--pageSelected, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
            : plain
              ? 'transparent'
              : 'var(--pageBackground, transparent)'
      }
      border="1px solid"
      borderColor={
        plain || selected
          ? 'transparent'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius={variant === 'circle' ? '100px' : '8px'}
      boxSizing="border-box"
      className={clsx(pageFont, className)}
      color={
        filled
          ? 'var(--onPrimary, #FFFFFF)'
          : selected
            ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
            : arrow
              ? 'var(--text, light-dark(#43434C, #E6E6E9))'
              : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight={selected ? 600 : 400}
      h="32px"
      justifyContent="center"
      letterSpacing="-0.02em"
      lineHeight="20px"
      minW="32px"
      px="4px"
      py="0"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      transition="background-color 0.15s, border-color 0.15s, box-shadow 0.15s"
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
  // As wide as the longest page needs from the start, so nothing moves as the page changes
  const digits = String(totalPages).length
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
            borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
            color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
          }}
          _focus={{
            borderColor:
              'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
            boxShadow:
              '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
            // Shadows are not drawn in forced colors, where this one is
            outline: '2px solid transparent',
          }}
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:focus, :disabled)': {
                  borderColor:
                    'var(--borderBold, light-dark(#93939B, #75757F))',
                },
              },
            },
          }}
          _motionReduce={{ transition: 'none' }}
          aria-describedby={totalId}
          aria-label={label}
          autoComplete="off"
          bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid var(--border, light-dark(#D4D4D9, #595963))"
          borderRadius="8px"
          boxSizing="border-box"
          className={clsx(pageFont, iosText, className)}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          disabled={disabled}
          fontSize="14px"
          h="40px"
          inputMode="numeric"
          letterSpacing="-0.02em"
          lineHeight="20px"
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
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
          styleVars={{ pageDigits: `${digits}ch` }}
          textAlign="center"
          transition="border-color 0.15s, box-shadow 0.15s"
          type="text"
          value={draft ?? page}
          w="max(56px, calc(var(--pageDigits) + 28px))"
        />
      </Item>
      <Item>
        <Box
          as="span"
          color="var(--caption, light-dark(#595963, #D4D4D9))"
          fontSize="14px"
          id={totalId}
          letterSpacing="-0.02em"
          lineHeight="20px"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
          whiteSpace="nowrap"
        >
          / {totalPages}
        </Box>
      </Item>
    </>
  )
}
