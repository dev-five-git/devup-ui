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
import { wordsOf } from '../DatePicker/words'
import {
  anchorOf,
  between,
  isSame,
  lengthOf,
  NOTHING,
  type Period,
  picked,
  type Side,
} from './period'
import { PeriodMonth } from './PeriodMonth'
import { ShortcutButton } from './ShortcutButton'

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
  /** Whether there is room for two months */
  two: boolean
  /** Whether it can be confirmed */
  ready: boolean
  /** Called with a period, or a part of one, that is not confirmed yet */
  onChange: (period: Period) => void
  onConfirm: () => void
}

const PLACES = ['left', 'right']

const button = () =>
  css({ flex: '1 1 50%', h: '40px', minW: '0', px: '4px', styleOrder: 2 })

/** One month of days, or two, to pick a period in with a mouse or keys. It counts once it is confirmed */
export function PeriodCalendar({
  period,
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
  const [last, setLast] = useState(period)
  const monthsRef = useRef<HTMLDivElement>(null)
  // As it opens, and as keys move
  const takesFocusRef = useRef(true)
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
  // Written in the field meanwhile
  if (!isSame(period, last)) {
    setLast(period)
    const day = period.start === last.start ? period.end : period.start
    if (day) moveTo(day)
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
    takesFocusRef.current = true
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

  return (
    <Box p="10px 10px 0" styleOrder={1}>
      <Flex ref={monthsRef} gap="20px" onKeyDown={handleKeyDown} styleOrder={1}>
        {months.map((month, index) => {
          const { year, month: number } = partsOf(month)!
          return (
            <Box key={PLACES[index]} flex="1 1 0" minW="0" styleOrder={1}>
              <Flex
                alignItems="center"
                h="50px"
                justifyContent="space-between"
                styleOrder={1}
              >
                {!two && arrow(-1)}
                <Box
                  aria-hidden
                  color="var(--text, light-dark(#272727, #F6F6F6))"
                  fontSize="16px"
                  fontWeight="700"
                  letterSpacing="-0.01em"
                  lineHeight="1.2"
                  pl={two ? '8px' : '0'}
                  styleOrder={1}
                >
                  {words.monthOfYear(year, number)}
                </Box>
                {!two && arrow(1)}
                {two && index > 0 && (
                  <Flex styleOrder={1}>
                    {arrow(-1)}
                    {arrow(1)}
                  </Flex>
                )}
              </Flex>
              <Box
                boxShadow="inset 0 1px 0 var(--popupBorder, var(--border, light-dark(#E4E4E4, #434343)))"
                styleOrder={1}
              >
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
              </Box>
            </Box>
          )
        })}
      </Flex>
      {!two && (
        <Flex justifyContent="flex-end" pt="4px" styleOrder={1}>
          {shortcuts}
        </Flex>
      )}
      <Flex
        alignItems="center"
        gap="20px"
        h="60px"
        justifyContent="space-between"
        mt={two ? '10px' : '0'}
        styleOrder={1}
      >
        {two && <Flex styleOrder={1}>{shortcuts}</Flex>}
        <Flex flex={two ? '0 0 300px' : '1'} gap="10px" minW="0" styleOrder={1}>
          <Button className={button()} onClick={onCancel}>
            {labels.cancel}
          </Button>
          <Button
            className={button()}
            disabled={!ready}
            onClick={onConfirm}
            variant="primary"
          >
            {labels.confirm}
          </Button>
        </Flex>
      </Flex>
    </Box>
  )
}
