'use client'

import { Box, Button, Flex } from '@devup-ui/react'
import { forwardRef, Fragment, useId, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { IconChevronDown } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'
import { BottomSheet } from '../BottomSheet'
import { Dropdown } from '../Dropdown'
import { Pagination, type PaginationProps } from './index'
import { itemsOn, pageAfterResize, pagesFor } from './items'
import { clampPage } from './pages'

const PAGE_SIZES = [10, 20, 50, 100]

export interface PaginationBarProps extends Omit<
  PaginationProps,
  'classNames' | 'ref' | 'totalPages'
> {
  /** How many items there are on all pages */
  totalItems: number
  /** How many items a page has, for a controlled bar */
  pageSize?: number
  /** How many items a page has at first, for an uncontrolled bar */
  defaultPageSize?: number
  /** Called with the number the user picks, before `onPageChange` where that moves to another page */
  onPageSizeChange?: (pageSize: number) => void
  /** The numbers to pick from */
  pageSizes?: number[]
  /** Says what the numbers are for */
  pageSizeLabel?: string
  /** Tells a number to pick, such as `10 rows` */
  formatPageSize?: (pageSize: number) => string
  /** Tells which items are on the page; all are 0 where there are none */
  formatRange?: (first: number, last: number, totalItems: number) => string
  classNames?: PaginationProps['classNames'] & {
    range?: string
    pageSizeLabel?: string
    pageSize?: string
  }
}

const defaultRange = (first: number, last: number, totalItems: number) =>
  totalItems > 0 ? `${first}-${last} of ${totalItems}` : '0 of 0'

/** A pagination between the items on the page and a choice of how many of them a page has */
export const PaginationBar = forwardRef<HTMLDivElement, PaginationBarProps>(
  function PaginationBar(
    {
      totalItems: totalItemsProp,
      page: pageProp,
      defaultPage = 1,
      onPageChange,
      pageSize: pageSizeProp,
      defaultPageSize = PAGE_SIZES[0],
      onPageSizeChange,
      pageSizes = PAGE_SIZES,
      pageSizeLabel = 'Items per page',
      formatPageSize = String,
      formatRange = defaultRange,
      disabled,
      className,
      classNames,
      colors,
      ...props
    },
    ref,
  ) {
    const id = useId()
    const [innerPage, setInnerPage] = useState(defaultPage)
    const [innerSize, setInnerSize] = useState(defaultPageSize)
    const [sheetOpen, setSheetOpen] = useState(false)
    const totalItems = Math.max(Math.floor(totalItemsProp) || 0, 0)
    const pageSize = Math.max(Math.floor(pageSizeProp ?? innerSize) || 1, 1)
    const totalPages = pagesFor(totalItems, pageSize)
    const page = clampPage(pageProp ?? innerPage, totalPages)
    const [first, last] = itemsOn(page, pageSize, totalItems)
    // The number in use is always there to see
    const sizes = [...new Set([...pageSizes, pageSize])]
      .sort((a, b) => a - b)
      .map((size) => ({ label: formatPageSize(size), value: String(size) }))

    const goTo = (next: number) => {
      setInnerPage(next)
      onPageChange?.(next)
    }
    const resize = (value: string) => {
      const next = Number(value)
      setSheetOpen(false)
      if (next === pageSize) return
      setInnerSize(next)
      onPageSizeChange?.(next)
      const nextPage = pageAfterResize(page, pageSize, next)
      if (nextPage !== page) goTo(nextPage)
    }

    return (
      <Box
        ref={ref}
        className={className}
        containerType="inline-size"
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
        w="100%"
      >
        <Box
          _container={{
            '(min-width: 720px)': {
              gridTemplateAreas: '"range pages size"',
              gridTemplateColumns: '1fr auto 1fr',
            },
          }}
          alignItems="center"
          display="grid"
          gap="16px 10px"
          gridTemplateAreas={'"range size" "pages pages"'}
          gridTemplateColumns="1fr auto"
          styleOrder={1}
        >
          <Box
            className={classNames?.range}
            color="var(--caption, light-dark(#595963, #D4D4D9))"
            fontSize="14px"
            gridArea="range"
            letterSpacing="-0.02em"
            lineHeight="20px"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
          >
            {/* Breaks at spaces alone, and not after the dash or between Korean letters */}
            {formatRange(first, last, totalItems)
              .split(' ')
              .map((word, index) => (
                // eslint-disable-next-line @eslint-react/no-array-index-key
                <Fragment key={index}>
                  {index > 0 && ' '}
                  <Box as="span" styleOrder={1} whiteSpace="nowrap">
                    {word}
                  </Box>
                </Fragment>
              ))}
          </Box>
          <Flex
            gridArea="pages"
            justifyContent="center"
            minW="0"
            styleOrder={1}
          >
            <Pagination
              {...props}
              classNames={classNames}
              disabled={disabled}
              onPageChange={goTo}
              page={page}
              totalPages={totalPages}
            />
          </Flex>
          <Flex
            alignItems="center"
            gap="8px"
            gridArea="size"
            justifyContent="flex-end"
            styleOrder={1}
          >
            <Box
              as="span"
              className={classNames?.pageSizeLabel}
              color="var(--caption, light-dark(#595963, #D4D4D9))"
              fontSize="14px"
              id={`${id}label`}
              letterSpacing="-0.02em"
              lineHeight="20px"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
              whiteSpace="nowrap"
            >
              {pageSizeLabel}
            </Box>
            {/* One of the two shows, by the width of the screen */}
            <Box
              display={['none', null, null, null, 'block']}
              flexShrink="0"
              styleOrder={1}
            >
              <Dropdown
                aria-labelledby={`${id}label`}
                className={classNames?.pageSize}
                compact
                disabled={disabled}
                onChange={resize}
                options={sizes}
                value={String(pageSize)}
              />
            </Box>
            <Button
              _disabled={{
                bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
                borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
                color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
                cursor: 'not-allowed',
              }}
              _focusVisible={{
                borderColor:
                  'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
                boxShadow:
                  '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                // Shadows are not drawn in forced colors, where this one is
                outline: '2px solid transparent',
              }}
              alignItems="center"
              aria-expanded={sheetOpen}
              aria-haspopup="dialog"
              aria-labelledby={`${id}label ${id}size`}
              bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
              border="1px solid var(--border, light-dark(#D4D4D9, #595963))"
              borderRadius="8px"
              boxSizing="border-box"
              className={clsx(pageFont, classNames?.pageSize)}
              color="var(--text, light-dark(#1B1B21, #FAFAFB))"
              cursor="pointer"
              disabled={disabled}
              display={['flex', null, null, null, 'none']}
              flexShrink="0"
              fontSize="14px"
              fontWeight="400"
              gap="8px"
              h="40px"
              id={`${id}size`}
              justifyContent="space-between"
              letterSpacing="-0.02em"
              lineHeight="20px"
              minW="88px"
              onClick={() => setSheetOpen(true)}
              px="11px"
              py="0"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
              type="button"
            >
              {formatPageSize(pageSize)}
              <Box
                as="span"
                color={
                  disabled
                    ? 'inherit'
                    : 'var(--inputIcon, light-dark(#75757F, #93939B))'
                }
                display="flex"
                styleOrder={1}
              >
                <IconChevronDown />
              </Box>
            </Button>
          </Flex>
        </Box>
        <BottomSheet
          onClose={() => setSheetOpen(false)}
          onSelect={resize}
          open={sheetOpen}
          options={sizes}
          title={pageSizeLabel}
          value={String(pageSize)}
        />
      </Box>
    )
  },
)
