import { Box, css, Flex } from '@devup-ui/react'
import { useMemo, useState } from 'react'

import { pageFont } from '../../utils/pageFont'
import { Button } from '../Button'
import {
  addMonths,
  clampDay,
  type Day,
  daysIn,
  partsOf,
  toDay,
  today,
} from './dates'
import { DayGrid } from './DayGrid'
import { IconChevron } from './IconChevron'
import { MonthGrid } from './MonthGrid'
import { wordsOf } from './words'
import { YearList } from './YearList'

export interface CalendarLabels {
  previousMonth: string
  nextMonth: string
  year: string
  month: string
  cancel: string
  confirm: string
  back: string
}

interface CalendarProps {
  value: Day
  min: Day
  max: Day
  isDateDisabled?: (day: Day) => boolean
  locale: string
  weekStart: number
  /** Whether there is no mouse: a day counts once it is confirmed, and years turn like a wheel */
  touch: boolean
  labels: CalendarLabels
  dayClassName?: string
  onPick: (day: Day) => void
  onCancel: () => void
}

const button = () =>
  css({ flex: 1, h: '40px', minW: '0', px: '4px', styleOrder: 2 })

/** A month of days, and the years and the months to get to another one */
export function Calendar({
  value,
  min,
  max,
  isDateDisabled,
  locale,
  weekStart,
  touch,
  labels,
  dayClassName,
  onPick,
  onCancel,
}: CalendarProps) {
  const words = useMemo(() => wordsOf(locale), [locale])
  const [view, setView] = useState<'day' | 'year' | 'month'>('day')
  const [cursor, setCursor] = useState(() =>
    clampDay(value || today(), min, max),
  )
  const [draft, setDraft] = useState(value)
  const { year, month } = partsOf(cursor)!
  const [turnedTo, setTurnedTo] = useState(year)
  const [firstYear, lastYear] = [min, max].map((day) => partsOf(day)!.year) as [
    number,
    number,
  ]

  const moveTo = (day: Day) => setCursor(clampDay(day, min, max))
  const showMonth = (count: number) => {
    moveTo(addMonths(cursor, count))
    setView('day')
  }
  const hasDays = (yearOf: number, monthOf: number) =>
    toDay({ year: yearOf, month: monthOf, day: daysIn(yearOf, monthOf) }) >=
      min && toDay({ year: yearOf, month: monthOf, day: 1 }) <= max
  const beside = (count: number) => {
    const parts = partsOf(addMonths(cursor, count))!
    return view === 'day' && hasDays(parts.year, parts.month)
  }

  const arrow = (count: -1 | 1) => (
    <Box
      _disabled={{
        color: 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:disabled)': {
              color: 'var(--text, light-dark(#272727, #F6F6F6))',
            },
          },
        },
      }}
      alignItems="center"
      aria-label={count < 0 ? labels.previousMonth : labels.nextMonth}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      color="var(--caption, #787878)"
      cursor="pointer"
      disabled={!beside(count)}
      display="flex"
      h="31px"
      justifyContent="center"
      onClick={() => moveTo(addMonths(cursor, count))}
      p="0"
      styleOrder={1}
      type="button"
      w="36px"
    >
      <IconChevron to={count < 0 ? 'previous' : 'next'} />
    </Box>
  )
  const heading = (of: 'year' | 'month', text: string) => {
    const open = view === of
    return (
      <Box
        _focusVisible={{
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        }}
        _media={{
          '(hover: hover)': {
            _hover: !open && {
              bg: 'var(--primaryBackground, var(--primaryBg, light-dark(#F4F3FA, #F4F3FA0D)))',
            },
          },
        }}
        alignItems="center"
        aria-expanded={open}
        aria-label={`${of === 'year' ? labels.year : labels.month}, ${text}`}
        as="button"
        bg={
          open
            ? 'var(--dateActive, var(--secondary, light-dark(#E3E0F2, #272331)))'
            : 'transparent'
        }
        border="none"
        borderRadius="8px"
        className={pageFont}
        color={
          open
            ? 'var(--primary, light-dark(#674DC7, #8163E1))'
            : 'var(--text, light-dark(#272727, #F6F6F6))'
        }
        cursor="pointer"
        display="flex"
        fontSize="16px"
        fontWeight="700"
        gap="4px"
        h="31px"
        letterSpacing="-0.01em"
        lineHeight="1.2"
        onClick={() => {
          setTurnedTo(year)
          setView(open ? 'day' : of)
        }}
        pl="8px"
        pr="4px"
        py="0"
        styleOrder={1}
        type="button"
        whiteSpace="nowrap"
      >
        {text}
        <IconChevron to="down" />
      </Box>
    )
  }

  return (
    <>
      <Flex
        alignItems="center"
        gap="14px"
        h="51px"
        justifyContent="center"
        styleOrder={1}
      >
        {arrow(-1)}
        {heading('year', words.year(year))}
        {heading('month', words.month(month))}
        {arrow(1)}
      </Flex>
      <Box
        boxShadow="inset 0 1px 0 var(--popupBorder, var(--border, light-dark(#E4E4E4, #434343)))"
        styleOrder={1}
      >
        {view === 'day' && (
          <DayGrid
            cursor={cursor}
            dayClassName={dayClassName}
            isAvailable={(day) =>
              day >= min && day <= max && !isDateDisabled?.(day)
            }
            onMove={moveTo}
            onPick={(day) => {
              setCursor(day)
              setDraft(day)
              if (!touch) onPick(day)
            }}
            value={draft}
            weekStart={weekStart}
            words={words}
          />
        )}
        {view === 'month' && (
          <MonthGrid
            isAvailable={(value) => hasDays(year, value)}
            label={labels.month}
            month={month}
            onPick={(value) => showMonth(value - month)}
            words={words}
          />
        )}
        {view === 'year' && (
          <YearList
            first={firstYear}
            label={labels.year}
            last={lastYear}
            onPick={(value) =>
              touch ? setTurnedTo(value) : showMonth((value - year) * 12)
            }
            wheel={touch}
            words={words}
            year={touch ? turnedTo : year}
          />
        )}
      </Box>
      {touch && (
        <Flex gap="10px" p="10px" styleOrder={1}>
          <Button
            className={button()}
            onClick={view === 'day' ? onCancel : () => setView('day')}
          >
            {view === 'day' ? labels.cancel : labels.back}
          </Button>
          {view !== 'month' && (
            <Button
              className={button()}
              disabled={view === 'day' && !draft}
              onClick={() =>
                view === 'day'
                  ? onPick(draft)
                  : showMonth((turnedTo - year) * 12)
              }
              variant="primary"
            >
              {labels.confirm}
            </Button>
          )}
        </Flex>
      )}
    </>
  )
}
