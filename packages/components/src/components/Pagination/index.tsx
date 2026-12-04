'use client'

import { Box, Button, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useState,
} from 'react'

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
  /** How many pages to show on each side of the current page before an ellipsis */
  siblingCount?: number
  /** Whether every button is disabled */
  disabled?: boolean
  /** The accessible name of the previous page button */
  previousLabel?: string
  /** The accessible name of the next page button */
  nextLabel?: string
  /** The accessible name of a page button */
  getPageLabel?: (page: number) => string
  classNames?: {
    item?: string
    selected?: string
    ellipsis?: string
  }
  colors?: {
    primary?: string
    selectedBackground?: string
    text?: string
    border?: string
    inputBackground?: string
    disabledText?: string
  }
}

type PageItem = number | 'start-ellipsis' | 'end-ellipsis'

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index)
}

/**
 * The pages to show: the first, the last, the current one with `siblingCount`
 * pages on each side, and an ellipsis for each gap of more than one page.
 * The number of items stays the same wherever the current page is.
 */
export function getPageItems(
  page: number,
  totalPages: number,
  siblingCount: number,
): PageItem[] {
  // first, last, current, its siblings and two ellipses
  const slots = siblingCount * 2 + 5
  if (totalPages <= slots) return range(1, totalPages)

  const sideSlots = slots - 2
  if (page <= siblingCount + 3) {
    return [...range(1, sideSlots), 'end-ellipsis', totalPages]
  }
  if (page >= totalPages - siblingCount - 2) {
    return [
      1,
      'start-ellipsis',
      ...range(totalPages - sideSlots + 1, totalPages),
    ]
  }
  return [
    1,
    'start-ellipsis',
    ...range(page - siblingCount, page + siblingCount),
    'end-ellipsis',
    totalPages,
  ]
}

const defaultPageLabel = (page: number) => `Page ${page}`

/** Page navigation: previous and next buttons around the page numbers, in a `navigation` landmark */
export const Pagination = forwardRef<HTMLElement, PaginationProps>(
  function Pagination(
    {
      totalPages: totalPagesProp,
      page: pageProp,
      defaultPage = 1,
      onPageChange,
      siblingCount: siblingCountProp = 1,
      disabled = false,
      previousLabel = 'Previous page',
      nextLabel = 'Next page',
      getPageLabel = defaultPageLabel,
      classNames,
      colors,
      'aria-label': ariaLabel = 'Pagination',
      ...props
    },
    ref,
  ) {
    const totalPages = Math.max(Math.floor(totalPagesProp) || 1, 1)
    const siblingCount = Math.max(Math.floor(siblingCountProp) || 0, 0)
    const [innerPage, setInnerPage] = useState(defaultPage)
    const page = Math.min(
      Math.max(Math.floor(pageProp ?? innerPage) || 1, 1),
      totalPages,
    )

    const goTo = (next: number) => {
      if (next === page) return
      setInnerPage(next)
      onPageChange?.(next)
    }

    return (
      <Box
        ref={ref}
        aria-label={ariaLabel}
        as="nav"
        styleVars={{
          primary: colors?.primary,
          selectedBackground: colors?.selectedBackground,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          disabledText: colors?.disabledText,
        }}
        {...props}
      >
        <Flex
          alignItems="center"
          as="ul"
          flexWrap="wrap"
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
          styleOrder={1}
        >
          <li>
            <PageButton
              aria-label={previousLabel}
              className={classNames?.item}
              disabled={disabled || page === 1}
              onClick={() => goTo(page - 1)}
            >
              <ChevronIcon direction="left" />
            </PageButton>
          </li>
          {getPageItems(page, totalPages, siblingCount).map((item) =>
            typeof item === 'number' ? (
              <li key={item}>
                <PageButton
                  aria-current={item === page ? 'page' : undefined}
                  aria-label={getPageLabel(item)}
                  className={
                    item === page
                      ? `${classNames?.item ?? ''} ${classNames?.selected ?? ''}`.trim() ||
                        undefined
                      : classNames?.item
                  }
                  disabled={disabled}
                  onClick={() => goTo(item)}
                >
                  {item}
                </PageButton>
              </li>
            ) : (
              <Flex
                key={item}
                alignItems="center"
                aria-hidden
                as="li"
                className={classNames?.ellipsis}
                color="var(--text, light-dark(#272727, #F6F6F6))"
                fontSize="14px"
                h="40px"
                justifyContent="center"
                styleOrder={1}
                w="24px"
              >
                …
              </Flex>
            ),
          )}
          <li>
            <PageButton
              aria-label={nextLabel}
              className={classNames?.item}
              disabled={disabled || page === totalPages}
              onClick={() => goTo(page + 1)}
            >
              <ChevronIcon direction="right" />
            </PageButton>
          </li>
        </Flex>
      </Box>
    )
  },
)

function PageButton(
  props: ComponentProps<'button'> & {
    'aria-current'?: 'page'
    children: ReactNode
  },
) {
  return (
    <Button
      _disabled={{
        bg: 'var(--inputBackground, light-dark(#FFFFFF, #2E2E2E))',
        borderColor: 'var(--border, light-dark(#E4E4E4, #434343))',
        color: 'var(--disabledText, light-dark(#C4C5D1, #5E5E62))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        outline: '2px solid var(--primary, light-dark(#674DC7, #8163E1))',
        outlineOffset: '2px',
      }}
      _hover={{
        borderColor: 'var(--primary, light-dark(#674DC7, #8163E1))',
      }}
      alignItems="center"
      bg="var(--inputBackground, light-dark(#FFFFFF, #2E2E2E))"
      border="1px solid var(--border, light-dark(#E4E4E4, #434343))"
      borderRadius="10px"
      boxSizing="border-box"
      color="var(--text, light-dark(#272727, #F6F6F6))"
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight="600"
      h="40px"
      justifyContent="center"
      letterSpacing="-0.02em"
      lineHeight="1.2"
      minW="40px"
      p="0 8px"
      selectors={{
        '&[aria-current=page]': {
          bg: 'var(--selectedBackground, light-dark(#E3E0F2, #2E2842))',
          borderColor: 'transparent',
          color: 'var(--primary, light-dark(#674DC7, #A290E7))',
          fontWeight: '800',
        },
      }}
      styleOrder={1}
      transition="all 0.1s ease-in-out"
      type="button"
      {...props}
    />
  )
}

function ChevronIcon({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="20"
      viewBox="0 0 20 20"
      width="20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={
          direction === 'left'
            ? 'M12.5 4.5L7 10l5.5 5.5'
            : 'M7.5 4.5L13 10l-5.5 5.5'
        }
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  )
}
