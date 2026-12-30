import { Box } from '@devup-ui/react'
import { type KeyboardEvent, useRef } from 'react'

import { pageFont } from '../../utils/pageFont'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { slimScrollbar } from '../../utils/scrollbar'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import type { Words } from './words'

/** Pixels a year of a wheel is tall */
const ROW = 48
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
    <Box
      // A wheel takes the place of the days
      h={wheel ? '288px' : 'auto'}
      pos="relative"
      py={wheel ? '24px' : '0'}
      styleOrder={1}
    >
      {wheel && (
        <Box
          aria-hidden
          bg="var(--dateActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))"
          borderRadius="8px"
          h="48px"
          left="0"
          pos="absolute"
          right="0"
          styleOrder={1}
          top="120px"
        />
      )}
      <Box
        ref={listRef}
        aria-label={label}
        boxSizing="border-box"
        className={wheel ? undefined : slimScrollbar}
        display="flex"
        flexDirection="column"
        gap={wheel ? '0' : '4px'}
        // Six years, or as many as show halves of others at both ends
        h={wheel ? '240px' : '212px'}
        // Room for the ring around a year, and for the scrollbar beside them
        ml={wheel ? '0' : '-4px'}
        mr={wheel ? '0' : '-12px'}
        onKeyDown={handleKeyDown}
        onScroll={(event) => {
          if (!wheel) return
          const { scrollTop } = event.currentTarget
          const index = Math.round(scrollTop / ROW)
          onPick(Math.min(Math.max(first + index, first), last))
        }}
        overflowY="auto"
        overscrollBehavior="contain"
        pl={wheel ? '0' : '4px'}
        pos="relative"
        pr={wheel ? '0' : '8px'}
        py={wheel ? '96px' : '0'}
        role="listbox"
        scrollbarWidth={wheel && 'none'}
        scrollSnapType={wheel ? 'y mandatory' : 'none'}
        selectors={{
          '&::-webkit-scrollbar': wheel && { display: 'none' },
        }}
        styleOrder={1}
      >
        {years.map((value) => {
          const chosen = value === year
          return (
            <Box
              key={value}
              _focusVisible={{
                boxShadow:
                  'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                // Shadows are not drawn in forced colors, where this one is
                outline: '2px solid transparent',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: !wheel &&
                    !chosen && {
                      bg: 'var(--dateHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
                    },
                },
              }}
              aria-selected={chosen}
              as="button"
              bg={
                chosen && !wheel
                  ? 'var(--dateActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
                  : 'transparent'
              }
              border="none"
              borderRadius="8px"
              className={pageFont}
              color={
                chosen
                  ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                  : wheel
                    ? 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
                    : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
              }
              cursor="pointer"
              flexShrink="0"
              fontSize={wheel ? '16px' : '14px'}
              fontWeight={chosen ? 600 : 400}
              h={wheel ? '48px' : '32px'}
              letterSpacing="-0.02em"
              lineHeight={wheel ? '24px' : '20px'}
              maxW="100%"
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
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
              tabIndex={chosen ? 0 : -1}
              type="button"
              // The scrollbar is beside them, not in place of a part of them
              w={wheel ? '100%' : '224px'}
            >
              {words.year(value)}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
