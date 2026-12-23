import { Box, css, Flex } from '@devup-ui/react'
import { useMemo, useState } from 'react'

import { Button } from '../Button'
import { CalendarHead, type CalendarView } from './CalendarHead'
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
  const [view, setView] = useState<CalendarView>('day')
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
  return (
    <>
      <CalendarHead
        beside={(count) => {
          const parts = partsOf(addMonths(cursor, count))!
          return hasDays(parts.year, parts.month)
        }}
        labels={labels}
        month={words.month(month)}
        onTurn={(count) => moveTo(addMonths(cursor, count))}
        onView={(next) => {
          setTurnedTo(year)
          setView(next)
        }}
        view={view}
        year={words.year(year)}
      />
      <Box
        boxShadow="inset 0 1px 0 var(--popupBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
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
