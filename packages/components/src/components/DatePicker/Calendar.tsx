import { css, Flex } from '@devup-ui/react'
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
import { dayNear, SEGMENTS, type Typed } from './typed'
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
  /** What is written in the field, which it shows the month of */
  typed: Typed
  /** Whether it takes focus as it opens. It stays in the field where someone types */
  takesFocus: boolean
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

const button = () => css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })

/** A month of days, and the years and the months to get to another one */
export function Calendar({
  value,
  typed,
  takesFocus: takesFocusAtFirst,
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
  const showing = (day: Day) => clampDay(dayNear(typed, day), min, max)
  const [cursor, setCursor] = useState(() => showing(value || today()))
  const [draft, setDraft] = useState(value)
  const [takesFocus, setTakesFocus] = useState(takesFocusAtFirst)
  const [last, setLast] = useState({ typed, value })
  if (value !== last.value) {
    setLast({ ...last, value })
    setDraft(value)
  }
  if (SEGMENTS.some((segment) => typed[segment] !== last.typed[segment])) {
    setLast({ typed, value })
    setCursor(showing(cursor))
    setView('day')
    setTakesFocus(false)
  }
  const { year, month } = partsOf(cursor)!
  const [turnedTo, setTurnedTo] = useState(year)
  const [firstYear, lastYear] = [min, max].map((day) => partsOf(day)!.year) as [
    number,
    number,
  ]

  const moveTo = (day: Day) => {
    const next = clampDay(day, min, max)
    setCursor(next)
    return next !== cursor
  }
  const showMonth = (count: number) => {
    moveTo(addMonths(cursor, count))
    setView('day')
  }
  const hasDays = (yearOf: number, monthOf: number) =>
    toDay({ year: yearOf, month: monthOf, day: daysIn(yearOf, monthOf) }) >=
      min && toDay({ year: yearOf, month: monthOf, day: 1 }) <= max
  return (
    // The line around it is a part of the 16px
    <Flex flexDirection="column" gap="8px" p="15px" styleOrder={1}>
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
          setTakesFocus(true)
        }}
        view={view}
        year={words.year(year)}
      />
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
          takesFocus={takesFocus}
          touch={touch}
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
          touch={touch}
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
      {touch && (
        <Flex gap="8px" pt="8px" styleOrder={1}>
          <Button
            className={button()}
            onClick={view === 'day' ? onCancel : () => setView('day')}
            size="lg"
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
              size="lg"
              variant="primary"
            >
              {labels.confirm}
            </Button>
          )}
        </Flex>
      )}
    </Flex>
  )
}
