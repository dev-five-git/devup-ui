import { Box } from '@devup-ui/react'
import { useMemo } from 'react'

import { pageFont } from '../../utils/pageFont'
import {
  type Day,
  monthOf,
  partsOf,
  today,
  weekday,
  weeksOf,
} from '../DatePicker/dates'
import type { Words } from '../DatePicker/words'
import { includes, type Period, type Side } from './period'

interface PeriodMonthProps {
  /** A day of the month it shows */
  month: Day
  period: Period
  /** What the period would be with the day that is pointed at */
  preview?: Period
  /** The day keys move from */
  cursor: Day
  weekStart: number
  words: Words
  labels: Record<Side, string>
  isAvailable: (day: Day) => boolean
  dayClassName?: string
  /** Whether days are as large as a finger needs */
  touch?: boolean
  onPick: (day: Day) => void
  /** Called with the day the mouse is on, or with nothing as it leaves */
  onPoint?: (day: Day) => void
}

/** The days of a month, with those of a period */
export function PeriodMonth({
  month,
  period,
  preview,
  cursor,
  weekStart,
  words,
  labels,
  isAvailable,
  dayClassName,
  touch = false,
  onPick,
  onPoint,
}: PeriodMonthProps) {
  const { year, month: number } = partsOf(month)!
  const weeks = useMemo(
    () => weeksOf(year, number, weekStart),
    [number, weekStart, year],
  )
  const now = today()
  const range = preview ?? period

  return (
    <Box
      aria-label={words.monthOfYear(year, number)}
      aria-multiselectable
      display="flex"
      flexDirection="column"
      gap="4px"
      onPointerLeave={() => onPoint?.('')}
      role="grid"
      styleOrder={1}
      textAlign="center"
    >
      <Box
        // The days scroll under it on a low screen
        bg={touch && 'var(--containerBackground, light-dark(#FFFFFF, #2A2A32))'}
        display="grid"
        gridTemplateColumns="repeat(7, minmax(0, 1fr))"
        pos={touch && 'sticky'}
        role="row"
        styleOrder={1}
        top={touch && '0'}
        zIndex={touch && 2}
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
            const { day: date } = partsOf(day)!
            if (monthOf(day) !== monthOf(month)) {
              // Another month has it as well, to be picked there
              return (
                <Box
                  key={day}
                  color="var(--otherDays, var(--inputDisabledText, light-dark(#93939B, #595963)))"
                  fontSize="14px"
                  letterSpacing="-0.02em"
                  lineHeight={touch ? '40px' : '32px'}
                  role="gridcell"
                  selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                  styleOrder={1}
                >
                  <span aria-hidden>{date}</span>
                </Box>
              )
            }
            const available = isAvailable(day)
            const inside = includes(range, day)
            const sides = (['start', 'end'] as const).filter(
              (side) => period[side] === day,
            )
            const chosen = sides.length > 0
            const isToday = day === now && !chosen
            const first = !inside || range.start === day
            const last = !inside || range.end === day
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
                      !chosen &&
                      !inside && {
                        bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                      },
                  },
                }}
                aria-current={day === now ? 'date' : undefined}
                aria-disabled={!available || undefined}
                aria-label={[
                  words.full(day),
                  ...sides.map((side) => labels[side]),
                ].join(', ')}
                aria-selected={chosen || (inside && !preview)}
                as="button"
                bg={
                  chosen
                    ? 'var(--primary, #634AF8)'
                    : !inside
                      ? 'transparent'
                      : preview
                        ? 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
                        : 'var(--primary20, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
                }
                border="1px solid"
                borderColor={
                  isToday
                    ? 'var(--borderBold, light-dark(#93939B, #75757F))'
                    : 'transparent'
                }
                borderRadius={
                  first
                    ? last
                      ? '8px'
                      : '8px 0 0 8px'
                    : last
                      ? '0 8px 8px 0'
                      : '0'
                }
                boxSizing="border-box"
                className={
                  dayClassName ? `${pageFont} ${dayClassName}` : pageFont
                }
                color={
                  chosen
                    ? 'var(--onPrimary, #FFF)'
                    : available
                      ? isToday
                        ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                        : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                      : 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                }
                cursor={available ? 'pointer' : 'not-allowed'}
                fontSize="14px"
                fontWeight={chosen || isToday ? 600 : 400}
                h={touch ? '40px' : '32px'}
                letterSpacing="-0.02em"
                lineHeight="20px"
                onClick={() => available && onPick(day)}
                onPointerEnter={({ pointerType }) =>
                  pointerType === 'mouse' && onPoint?.(available ? day : '')
                }
                p="0"
                pos="relative"
                role="gridcell"
                selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                styleOrder={1}
                tabIndex={day === cursor ? 0 : -1}
                textDecoration={available || chosen ? 'none' : 'line-through'}
                type="button"
              >
                {date}
              </Box>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
