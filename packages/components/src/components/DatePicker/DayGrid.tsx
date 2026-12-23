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
  onMove: (day: Day) => void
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
  onMove,
  onPick,
}: DayGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  // As it opens, and as keys move
  const takesFocusRef = useRef(true)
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
    takesFocusRef.current = true
    onMove(next)
  }

  return (
    <Box
      ref={gridRef}
      aria-label={words.monthOfYear(year, month)}
      onKeyDown={handleKeyDown}
      p="12px"
      role="grid"
      styleOrder={1}
    >
      <Box
        display="grid"
        gap="4px"
        gridTemplateColumns="repeat(7, minmax(0, 1fr))"
        role="row"
        styleOrder={1}
      >
        {weeks[0]?.map((day) => (
          <Box
            key={day}
            aria-label={words.longWeekday(weekday(day))}
            color="var(--caption, light-dark(#595963, #D4D4D9))"
            lineHeight="30px"
            role="columnheader"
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
          gap="4px"
          gridTemplateColumns="repeat(7, minmax(0, 1fr))"
          py="3px"
          role="row"
          styleOrder={1}
        >
          {week.map((day) => {
            const available = isAvailable(day)
            const chosen = day === value
            const parts = partsOf(day)!
            return (
              <Box
                key={day}
                _focusVisible={{
                  outline:
                    '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
                }}
                _media={{
                  '(hover: hover)': {
                    _hover: available &&
                      !chosen && {
                        bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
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
                  chosen || day === now
                    ? 'var(--primary, light-dark(#634AF8, #7B6CFE))'
                    : 'transparent'
                }
                borderRadius="4px"
                boxSizing="border-box"
                className={
                  dayClassName ? `${pageFont} ${dayClassName}` : pageFont
                }
                color={
                  chosen
                    ? '#FFF'
                    : !available
                      ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                      : parts.month === month
                        ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                        : 'var(--caption, light-dark(#595963, #D4D4D9))'
                }
                cursor={available ? 'pointer' : 'not-allowed'}
                fontSize="14px"
                fontWeight={chosen ? 600 : 400}
                h="33px"
                letterSpacing="-0.02em"
                lineHeight="1.2"
                onClick={() => available && onPick(day)}
                p="0"
                role="gridcell"
                styleOrder={1}
                tabIndex={day === cursor ? 0 : -1}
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
