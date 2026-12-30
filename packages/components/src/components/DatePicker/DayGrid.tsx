import { Box } from '@devup-ui/react'
import { type KeyboardEvent, useMemo, useRef } from 'react'

import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type Day, dayByKey, partsOf, today, weekday, weeksOf } from './dates'
import type { Words } from './words'

interface DayGridProps {
  /** The day keys move from, whose month it shows */
  cursor: Day
  /** The day that is picked, if there is one */
  value: Day
  weekStart: number
  words: Words
  isAvailable: (day: Day) => boolean
  dayClassName?: string
  /** Whether days are as large as a finger needs */
  touch: boolean
  /** Whether it takes focus as it shows */
  takesFocus: boolean
  /** Moves the cursor, and tells whether there was a day to move to */
  onMove: (day: Day) => boolean
  onPick: (day: Day) => void
}

/** The days of a month, which arrow keys move over */
export function DayGrid({
  cursor,
  value,
  weekStart,
  words,
  isAvailable,
  dayClassName,
  touch,
  takesFocus,
  onMove,
  onPick,
}: DayGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  // As it shows, and as keys move
  const takesFocusRef = useRef(takesFocus)
  const { year, month } = partsOf(cursor)!
  const weeks = useMemo(
    () => weeksOf(year, month, weekStart),
    [month, weekStart, year],
  )
  const now = today()

  useBrowserLayoutEffect(() => {
    if (!takesFocusRef.current) return
    takesFocusRef.current = false
    gridRef.current
      ?.querySelector<HTMLElement>('[tabindex="0"]')
      ?.focus({ preventScroll: true })
  }, [cursor])

  const handleKeyDown = (event: KeyboardEvent) => {
    const next = dayByKey(cursor, event, weekStart)
    if (!next) return
    event.preventDefault()
    takesFocusRef.current = onMove(next)
  }

  return (
    <Box
      ref={gridRef}
      aria-label={words.monthOfYear(year, month)}
      display="flex"
      flexDirection="column"
      gap="4px"
      onKeyDown={handleKeyDown}
      role="grid"
      styleOrder={1}
      textAlign="center"
    >
      <Box
        display="grid"
        gridTemplateColumns="repeat(7, minmax(0, 1fr))"
        role="row"
        styleOrder={1}
      >
        {weeks[0]?.map((day) => (
          <Box
            key={day}
            aria-label={words.longWeekday(weekday(day))}
            color="var(--caption, light-dark(#595963, #D4D4D9))"
            fontSize="12px"
            letterSpacing="-0.01em"
            lineHeight="24px"
            role="columnheader"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
          >
            {words.weekday(weekday(day))}
          </Box>
        ))}
      </Box>
      {weeks.map((week) => (
        <Box
          key={week[0]}
          display="grid"
          gridTemplateColumns="repeat(7, minmax(0, 1fr))"
          role="row"
          styleOrder={1}
        >
          {week.map((day) => {
            const available = isAvailable(day)
            const chosen = day === value
            const isToday = day === now && !chosen
            const parts = partsOf(day)!
            return (
              <Box
                key={day}
                _focusVisible={
                  chosen
                    ? {
                        // Its own color hides one that is next to it
                        outline:
                          '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                        outlineOffset: '2px',
                        zIndex: 1,
                      }
                    : {
                        boxShadow:
                          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                        // Shadows are not drawn in forced colors, where this one is
                        outline: '2px solid transparent',
                        zIndex: 1,
                      }
                }
                _media={{
                  '(hover: hover)': {
                    _hover: available &&
                      !chosen && {
                        bg: 'var(--dateHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
                      },
                  },
                }}
                aria-current={day === now ? 'date' : undefined}
                aria-disabled={!available || undefined}
                aria-label={words.full(day)}
                aria-selected={chosen}
                as="button"
                bg={chosen ? 'var(--primary, #634AF8)' : 'transparent'}
                border="1px solid"
                borderColor={
                  isToday
                    ? 'var(--borderBold, light-dark(#93939B, #75757F))'
                    : 'transparent'
                }
                borderRadius="8px"
                boxSizing="border-box"
                className={
                  dayClassName ? `${pageFont} ${dayClassName}` : pageFont
                }
                color={
                  chosen
                    ? 'var(--onPrimary, #FFF)'
                    : !available
                      ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                      : isToday
                        ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                        : parts.month === month
                          ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                          : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
                }
                cursor={available ? 'pointer' : 'not-allowed'}
                fontSize="14px"
                fontWeight={chosen || isToday ? 600 : 400}
                h={touch ? '40px' : '32px'}
                letterSpacing="-0.02em"
                lineHeight="20px"
                onClick={() => available && onPick(day)}
                p="0"
                pos="relative"
                role="gridcell"
                selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                styleOrder={1}
                tabIndex={day === cursor ? 0 : -1}
                // Paler than a day of another month, which can be picked
                textDecoration={available || chosen ? 'none' : 'line-through'}
                type="button"
              >
                {parts.day}
              </Box>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
