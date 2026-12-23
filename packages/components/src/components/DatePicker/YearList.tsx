import { Box } from '@devup-ui/react'
import { type KeyboardEvent, useRef } from 'react'

import { pageFont } from '../../utils/pageFont'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import type { Words } from './words'

/** Pixels a year is tall */
const ROW = 40
const STEPS: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  PageUp: -10,
  PageDown: 10,
}

interface YearListProps {
  first: number
  last: number
  /** The year that is picked, or in the middle of a wheel */
  year: number
  label: string
  words: Words
  /** Whether the year in the middle is the one that is picked, as a finger turns the list */
  wheel: boolean
  /** Called with the year that is pressed, or that comes to the middle of a wheel */
  onPick: (year: number) => void
}

/** The years there are to pick from, in a list that scrolls */
export function YearList({
  first,
  last,
  year,
  label,
  words,
  wheel,
  onPick,
}: YearListProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const startRef = useRef(year)

  const optionOf = (value: number) =>
    listRef.current?.children[value - first] as HTMLElement | undefined
  // Scrolls the list alone: `scrollIntoView` would scroll the page too
  const showYear = (value: number, behavior: ScrollBehavior) => {
    const list = listRef.current
    const option = optionOf(value)
    if (!list || !option) return
    list.scrollTo?.({
      behavior,
      top: option.offsetTop - (list.clientHeight - option.offsetHeight) / 2,
    })
  }

  useBrowserLayoutEffect(() => {
    const start = startRef.current
    showYear(start, 'instant')
    optionOf(start)?.focus({ preventScroll: true })
    // Where it opens is where it was, whatever is picked since
  }, [])

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const from =
      first + [...event.currentTarget.children].indexOf(event.target as Element)
    const next = Math.min(Math.max(from + step, first), last)
    optionOf(next)?.focus({ preventScroll: true })
    showYear(next, 'instant')
  }

  return (
    <Box h="288px" pos="relative" styleOrder={1}>
      {wheel && (
        <Box
          aria-hidden
          bg="var(--dateActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))"
          borderRadius="10px"
          h="40px"
          left="20px"
          pos="absolute"
          right="20px"
          styleOrder={1}
          top="124px"
        />
      )}
      <Box
        ref={listRef}
        aria-label={label}
        boxSizing="border-box"
        h={wheel ? '200px' : '210px'}
        // The years at both ends fade, as there are more
        maskImage={
          wheel
            ? 'linear-gradient(#0000004D, #000 80px, #000 120px, #0000004D)'
            : 'linear-gradient(#0000004D, #000 40px, #000 170px, #0000004D)'
        }
        onKeyDown={handleKeyDown}
        onScroll={(event) => {
          if (!wheel) return
          const { scrollTop } = event.currentTarget
          const index = Math.round(scrollTop / ROW)
          onPick(Math.min(Math.max(first + index, first), last))
        }}
        overflowY="auto"
        overscrollBehavior="contain"
        pos="absolute"
        px={wheel ? '20px' : '10px'}
        py={wheel ? '80px' : '0'}
        right={wheel ? '0' : '10px'}
        role="listbox"
        scrollSnapType={wheel ? 'y mandatory' : 'none'}
        selectors={{
          '&::-webkit-scrollbar': { w: wheel ? '0' : '6px' },
          '&::-webkit-scrollbar-thumb': {
            bg: 'var(--caption, light-dark(#595963, #D4D4D9))',
            borderRadius: '100px',
          },
          '&::-webkit-scrollbar-track': {
            bg: 'var(--dateTrack, light-dark(#F5F5F5, #2E2E2E))',
            borderRadius: '100px',
          },
        }}
        styleOrder={1}
        top={wheel ? '44px' : '39px'}
        w={wheel ? '100%' : 'calc(100% - 10px)'}
      >
        {years.map((value) => {
          const chosen = value === year
          return (
            <Box
              key={value}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
                outlineOffset: '-2px',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: !wheel && {
                    bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
                  },
                },
              }}
              aria-selected={chosen}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              className={pageFont}
              color={
                chosen
                  ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                  : wheel
                    ? 'var(--caption, light-dark(#595963, #D4D4D9))'
                    : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
              }
              cursor="pointer"
              display="block"
              fontSize="16px"
              fontWeight={chosen ? 700 : 400}
              h="40px"
              letterSpacing="-0.01em"
              onClick={() =>
                wheel
                  ? showYear(
                      value,
                      prefersReducedMotion() ? 'instant' : 'smooth',
                    )
                  : onPick(value)
              }
              p="0"
              role="option"
              scrollSnapAlign="center"
              styleOrder={1}
              tabIndex={chosen ? 0 : -1}
              type="button"
              w="100%"
            >
              {words.year(value)}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
