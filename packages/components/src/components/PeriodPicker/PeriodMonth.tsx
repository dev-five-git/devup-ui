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
      onPointerLeave={() => onPoint?.('')}
      p="12px"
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
          gridTemplateColumns="repeat(7, minmax(0, 1fr))"
          py="3px"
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
                  color="var(--inputIcon, light-dark(#75757F, #93939B))"
                  lineHeight="33px"
                  role="gridcell"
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
            const first = !inside || range.start === day
            const last = !inside || range.end === day
            return (
              <Box
                key={day}
                _focusVisible={{
                  outline:
                    '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
                  zIndex: 1,
                }}
                _media={{
                  '(hover: hover)': {
                    _hover: available &&
                      !chosen &&
                      !inside && {
                        bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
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
                  chosen || day === now
                    ? 'var(--primary, light-dark(#634AF8, #7B6CFE))'
                    : 'transparent'
                }
                borderRadius={
                  first
                    ? last
                      ? '4px'
                      : '4px 0 0 4px'
                    : last
                      ? '0 4px 4px 0'
                      : '0'
                }
                boxSizing="border-box"
                className={
                  dayClassName ? `${pageFont} ${dayClassName}` : pageFont
                }
                color={
                  chosen
                    ? '#FFF'
                    : available
                      ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                      : inside
                        ? 'var(--caption, light-dark(#595963, #D4D4D9))'
                        : 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                }
                cursor={available ? 'pointer' : 'not-allowed'}
                fontSize="14px"
                fontWeight={chosen ? 600 : 400}
                h="33px"
                letterSpacing="-0.02em"
                lineHeight="1.2"
                onClick={() => available && onPick(day)}
                onPointerEnter={({ pointerType }) =>
                  pointerType === 'mouse' && onPoint?.(available ? day : '')
                }
                p="0"
                pos="relative"
                role="gridcell"
                styleOrder={1}
                tabIndex={day === cursor ? 0 : -1}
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
