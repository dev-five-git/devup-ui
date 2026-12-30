import { Box, css, Flex } from '@devup-ui/react'
import { type KeyboardEvent, useMemo, useRef, useState } from 'react'

import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Button } from '../Button'
import type { CalendarLabels } from '../DatePicker/Calendar'
import { MonthArrow } from '../DatePicker/CalendarHead'
import {
  addDays,
  addMonths,
  clampDay,
  type Day,
  dayByKey,
  monthOf,
  partsOf,
  today,
} from '../DatePicker/dates'
import { dayNear, SEGMENTS } from '../DatePicker/typed'
import { wordsOf } from '../DatePicker/words'
import {
  anchorOf,
  between,
  lengthOf,
  NOTHING,
  type Period,
  picked,
  type Side,
} from './period'
import { PeriodMonth } from './PeriodMonth'
import { ShortcutButton } from './ShortcutButton'
import type { TypedPeriod } from './useTypedPeriod'

export type PeriodLabels = CalendarLabels &
  Record<Side | 'reset' | 'today' | 'next' | 'previous' | 'done', string>

/** What a calendar and the steps of a sheet have in common */
export interface PeriodProps {
  period: Period
  min: Day
  max: Day
  maxDays: number
  /** Whether a day can be the start or the end */
  isOpen: (day: Day) => boolean
  locale: string
  weekStart: number
  labels: PeriodLabels
  dayClassName?: string
  onCancel: () => void
}

export interface PeriodCalendarProps extends PeriodProps {
  /** What is written in the field, which it turns to */
  typed: TypedPeriod
  /** Whether it takes focus as it opens. It stays in the field where someone types */
  takesFocus: boolean
  /** Whether there is room for two months */
  two: boolean
  /** Whether it can be confirmed */
  ready: boolean
  /** Called with a period, or a part of one, that is not confirmed yet */
  onChange: (period: Period) => void
  onConfirm: () => void
}

const PLACES = ['left', 'right']
const SIDES: Side[] = ['start', 'end']

/** Of one month, which has a half of its width for each */
const half = css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })

/** One month of days, or two, to pick a period in with a mouse or keys. It counts once it is confirmed */
export function PeriodCalendar({
  period,
  typed,
  takesFocus,
  min,
  max,
  maxDays,
  isOpen,
  locale,
  weekStart,
  labels,
  dayClassName,
  onCancel,
  two,
  ready,
  onChange,
  onConfirm,
}: PeriodCalendarProps) {
  const words = useMemo(() => wordsOf(locale), [locale])
  const now = clampDay(today(), min, max)
  const [cursor, setCursor] = useState(period.start || period.end || now)
  const [left, setLeft] = useState(() => monthOf(cursor))
  const [pointed, setPointed] = useState<Day>('')
  const [last, setLast] = useState(typed)
  const monthsRef = useRef<HTMLDivElement>(null)
  // As it opens, and as keys move
  const takesFocusRef = useRef(takesFocus)
  const months = two ? [left, addMonths(left, 1)] : [left]
  const right = months.at(-1)!
  const shows = (day: Day) => months.includes(monthOf(day))
  const anchor = anchorOf(period)
  const isAvailable = (day: Day) =>
    isOpen(day) && (!anchor || lengthOf(between(anchor, day)) <= maxDays)

  /** Moves to a day, and turns to its month if it is not there */
  const moveTo = (day: Day) => {
    setCursor(day)
    if (day < left) setLeft(monthOf(day))
    else if (!shows(day)) setLeft(addMonths(monthOf(day), 1 - months.length))
  }
  // Written in the field meanwhile, or picked here
  const side = SIDES.find((of) =>
    SEGMENTS.some((segment) => typed[of][segment] !== last[of][segment]),
  )
  if (side) {
    setLast(typed)
    const day = clampDay(dayNear(typed[side], cursor), min, max)
    setCursor(day)
    // The start is beside the month after it, and the end beside the one before it, where the start may be
    if (!shows(day)) {
      setLeft(addMonths(monthOf(day), side === 'start' ? 0 : 1 - months.length))
    }
  }
  const turn = (count: -1 | 1) => {
    setLeft(addMonths(left, count))
    setCursor(clampDay(addMonths(cursor, count), min, max))
  }

  useBrowserLayoutEffect(() => {
    if (!takesFocusRef.current) return
    takesFocusRef.current = false
    monthsRef.current
      ?.querySelector<HTMLElement>('[tabindex="0"]')
      ?.focus({ preventScroll: true })
  }, [cursor, left])

  // One of the days that are there, for keys to get to
  const from = shows(cursor) ? cursor : left
  const handleKeyDown = (event: KeyboardEvent) => {
    const next = dayByKey(from, event, weekStart)
    if (!next) return
    event.preventDefault()
    const day = clampDay(next, min, max)
    // Where there is a day to move to
    takesFocusRef.current = day !== cursor
    moveTo(day)
    setPointed(isAvailable(day) ? day : '')
  }
  const arrow = (count: -1 | 1) => (
    <MonthArrow
      disabled={count < 0 ? addDays(left, -1) < min : addMonths(right, 1) > max}
      label={count < 0 ? labels.previousMonth : labels.nextMonth}
      onClick={() => turn(count)}
      to={count < 0 ? 'previous' : 'next'}
    />
  )
  const shortcuts = (
    <>
      <ShortcutButton onClick={() => onChange(NOTHING)}>
        {labels.reset}
      </ShortcutButton>
      <ShortcutButton
        main
        onClick={() => {
          setLeft(monthOf(now))
          setCursor(now)
        }}
      >
        {labels.today}
      </ShortcutButton>
    </>
  )

  /** As wide as an arrow, for the name of the month to be in the middle */
  const room = <Box flexShrink="0" styleOrder={1} w="32px" />

  return (
    // The line around it is a part of the 16px
    <Flex flexDirection="column" gap="16px" p="15px" styleOrder={1}>
      <Flex ref={monthsRef} gap="32px" onKeyDown={handleKeyDown} styleOrder={1}>
        {months.map((month, index) => {
          const { year, month: number } = partsOf(month)!
          return (
            <Flex
              key={PLACES[index]}
              flex="1 1 0"
              flexDirection="column"
              gap="8px"
              minW="0"
              styleOrder={1}
            >
              <Flex
                alignItems="center"
                h="32px"
                justifyContent="space-between"
                styleOrder={1}
              >
                {index === 0 ? arrow(-1) : room}
                <Box
                  aria-hidden
                  color="var(--text, light-dark(#1B1B21, #FAFAFB))"
                  fontSize="14px"
                  fontWeight="600"
                  letterSpacing="-0.02em"
                  lineHeight="20px"
                  selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                  styleOrder={1}
                >
                  {words.monthOfYear(year, number)}
                </Box>
                {index === months.length - 1 ? arrow(1) : room}
              </Flex>
              <PeriodMonth
                cursor={from}
                dayClassName={dayClassName}
                isAvailable={isAvailable}
                labels={labels}
                month={month}
                onPick={(day) => {
                  setCursor(day)
                  setPointed('')
                  onChange(picked(period, day))
                }}
                onPoint={setPointed}
                period={period}
                preview={
                  anchor && pointed && pointed !== anchor
                    ? between(anchor, pointed)
                    : undefined
                }
                weekStart={weekStart}
                words={words}
              />
            </Flex>
          )
        })}
      </Flex>
      {two ? (
        <Box
          bg="var(--border, light-dark(#E6E6E9, #43434C))"
          h="1px"
          styleOrder={1}
        />
      ) : (
        <Flex justifyContent="flex-end" my="-8px" styleOrder={1}>
          {shortcuts}
        </Flex>
      )}
      <Flex
        alignItems="center"
        gap="8px"
        justifyContent="space-between"
        styleOrder={1}
      >
        {two && <Flex styleOrder={1}>{shortcuts}</Flex>}
        <Flex flex={two ? 'none' : '1'} gap="8px" minW="0" styleOrder={1}>
          <Button className={two ? undefined : half} onClick={onCancel}>
            {labels.cancel}
          </Button>
          <Button
            className={two ? undefined : half}
            disabled={!ready}
            onClick={onConfirm}
            variant="primary"
          >
            {labels.confirm}
          </Button>
        </Flex>
      </Flex>
    </Flex>
  )
}
