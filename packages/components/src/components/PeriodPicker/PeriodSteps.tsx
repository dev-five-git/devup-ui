import { Box, css, Flex } from '@devup-ui/react'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'

import { cutHalfway } from '../../utils/cutHalfway'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Button } from '../Button'
import { CalendarHead, type CalendarView } from '../DatePicker/CalendarHead'
import {
  addDays,
  addMonths,
  clampDay,
  type Day,
  dayByKey,
  daysIn,
  monthOf,
  partsOf,
  toDay,
  today,
} from '../DatePicker/dates'
import { MonthGrid } from '../DatePicker/MonthGrid'
import { typedOf } from '../DatePicker/typed'
import { wordsOf } from '../DatePicker/words'
import { YearList } from '../DatePicker/YearList'
import { lengthOf, NOTHING, type Period, type Side, withSide } from './period'
import type { PeriodProps } from './PeriodCalendar'
import { PeriodMonth } from './PeriodMonth'
import { ShortcutButton } from './ShortcutButton'

/** What scrolls of the steps: the calendar, or all but the buttons on a very low screen */
const scrollerOf = (area: HTMLElement, calendar: HTMLElement) =>
  getComputedStyle(calendar).overflowY === 'auto' ? calendar : area

const button = () =>
  css({ flex: '1 1 50%', h: '40px', minW: '0', px: '4px', styleOrder: 2 })

/** The start and then the end of a period, picked one after the other where there is no mouse */
export function PeriodSteps({
  period: value,
  min,
  max,
  maxDays,
  isOpen,
  locale,
  weekStart,
  labels,
  dayClassName,
  onCancel,
  onPick,
}: PeriodProps & { onPick: (period: Period) => void }) {
  const words = useMemo(() => wordsOf(locale), [locale])
  const now = clampDay(today(), min, max)
  const [step, setStep] = useState<Side>('start')
  const [draft, setDraft] = useState(value)
  const [cursor, setCursor] = useState(value.start || now)
  const [view, setView] = useState<CalendarView>('day')
  const { year, month } = partsOf(cursor)!
  const [turnedTo, setTurnedTo] = useState(year)
  const areaRef = useRef<HTMLDivElement>(null)
  const calendarRef = useRef<HTMLDivElement>(null)
  // What brings a day into view: a step that begins, as it opens too, a key that moves to it, or the button for today.
  // The sheet has focus as it opens
  const seeksRef = useRef<'step' | 'key' | 'today' | undefined>('step')

  const isAvailable = (day: Day) =>
    isOpen(day) &&
    (step === 'start' ||
      (day >= draft.start &&
        lengthOf({ start: draft.start, end: day }) <= maxDays))
  const moveTo = (day: Day) => setCursor(clampDay(day, min, max))
  const showMonth = (count: number) => {
    moveTo(addMonths(cursor, count))
    setView('day')
  }
  const goTo = (side: Side) => {
    seeksRef.current = 'step'
    setStep(side)
    setView('day')
    setCursor(draft[side] || draft.start || cursor)
  }
  const [firstYear, lastYear] = [min, max].map((day) => partsOf(day)!.year) as [
    number,
    number,
  ]
  // Nothing is left to pick once a period there was is let go of
  const empties = !draft.start && !!value.start

  useBrowserLayoutEffect(() => {
    const fit = () => {
      const [area, calendar] = [areaRef.current!, calendarRef.current!]
      const scroller = scrollerOf(area, calendar)
      const { scrollTop } = scroller
      area.style.maxHeight = calendar.style.maxHeight = ''
      const { clientHeight, scrollHeight } = scroller
      if (scrollHeight > clientHeight + 1) {
        const weeks = [...calendar.querySelectorAll('[role=row]')].slice(1)
        scroller.style.maxHeight = `${cutHalfway(scroller, weeks, clientHeight)}px`
      }
      scroller.scrollTop = scrollTop
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  useEffect(() => {
    const seeks = seeksRef.current
    seeksRef.current = undefined
    const calendar = calendarRef.current!
    const day = calendar.querySelector<HTMLElement>('[tabindex="0"]')
    if (!seeks || !day) return
    const scroller = scrollerOf(areaRef.current!, calendar)
    if (seeks === 'key') day.focus({ preventScroll: true })
    // Nothing is picked yet, and the step is what there is to see
    if (seeks === 'step' && !draft.start) {
      scroller.scrollTop = 0
      return
    }
    const [own, seen] = [day, scroller].map((of) => of.getBoundingClientRect())
    const [below, above] = [own!.bottom - seen!.bottom, seen!.top - own!.top]
    // Along with a half of the week after it, or before it
    if (below > 0) scroller.scrollTop += below + own!.height / 2
    else if (above > 0) scroller.scrollTop -= above + own!.height / 2
  }, [cursor, draft.start, step])

  const handleKeyDown = (event: KeyboardEvent) => {
    const next = view === 'day' && dayByKey(cursor, event, weekStart)
    if (!next) return
    event.preventDefault()
    const day = clampDay(next, min, max)
    if (day === cursor) return
    seeksRef.current = 'key'
    setCursor(day)
  }

  const box = (side: Side) => {
    const current = step === side
    const day = draft[side]
    const typed = typedOf(day)
    const locked = side === 'end' && !draft.start
    return (
      <Box
        key={side}
        _focusVisible={{
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          outlineOffset: '2px',
        }}
        aria-current={current ? 'step' : undefined}
        aria-label={day ? `${labels[side]}, ${words.full(day)}` : labels[side]}
        as="button"
        bg="transparent"
        border="none"
        borderRadius="8px"
        className={pageFont}
        color={
          current
            ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
            : 'var(--caption, light-dark(#595963, #D4D4D9))'
        }
        cursor={locked ? 'not-allowed' : 'pointer'}
        disabled={locked}
        display="grid"
        fontSize="14px"
        gap="16px"
        gridColumn="1 / -1"
        gridTemplateColumns="subgrid"
        letterSpacing="-0.02em"
        lineHeight="1.2"
        onClick={() => goTo(side)}
        p="0"
        placeItems="center stretch"
        styleOrder={1}
        textAlign="left"
        type="button"
      >
        <Box as="span" fontSize="13px" fontWeight="600" styleOrder={1}>
          {labels[side]}
        </Box>
        <Flex
          alignItems="center"
          as="span"
          bg={
            current
              ? 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
              : 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
          }
          border="1px solid"
          borderColor={
            current
              ? 'var(--border, light-dark(#E6E6E9, #43434C))'
              : 'transparent'
          }
          borderRadius="8px"
          h="40px"
          px="11px"
          styleOrder={1}
        >
          {(['year', 'month', 'day'] as const).map((segment, index) => (
            <Box
              key={segment}
              as="span"
              color={
                typed[segment] || !current
                  ? 'inherit'
                  : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
              }
              styleOrder={1}
              whiteSpace="pre"
            >
              {index > 0 && ' - '}
              {typed[segment] || ['YYYY', 'MM', 'DD'][index]}
            </Box>
          ))}
        </Flex>
      </Box>
    )
  }

  return (
    <Flex
      flexDirection="column"
      // Under the 48px that a sheet leaves, its handle and the room at its end
      maxH="calc(100dvh - 98px - env(safe-area-inset-bottom))"
      styleOrder={1}
    >
      <Flex
        ref={areaRef}
        _media={{
          // So low that days and buttons that stay would leave no room for a calendar
          '(max-height: 479px)': {
            display: 'block',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
          },
        }}
        flexDirection="column"
        minH="0"
        styleOrder={1}
      >
        <Box
          display="grid"
          flexShrink="0"
          gap="10px 16px"
          gridTemplateColumns="auto minmax(0, 1fr)"
          mx="auto"
          styleOrder={1}
          w="min(100% - 20px, max(300px, 100% - 60px))"
        >
          {box('start')}
          {box('end')}
        </Box>
        {/* This alone scrolls on a low screen */}
        <Box
          ref={calendarRef}
          _media={{ '(max-height: 479px)': { overflowY: 'visible' } }}
          minH="0"
          mt="10px"
          mx="auto"
          onKeyDown={handleKeyDown}
          overflowY="auto"
          overscrollBehavior="contain"
          styleOrder={1}
          w="min(100% - 20px, max(300px, 100% - 60px))"
        >
          <CalendarHead
            beside={(count) =>
              count < 0
                ? addDays(monthOf(cursor), -1) >= min
                : addMonths(monthOf(cursor), 1) <= max
            }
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
              <PeriodMonth
                cursor={cursor}
                dayClassName={dayClassName}
                isAvailable={isAvailable}
                labels={labels}
                month={cursor}
                onPick={(day) => {
                  setCursor(day)
                  setDraft(withSide(draft, step, day, maxDays))
                }}
                period={draft}
                weekStart={weekStart}
                words={words}
              />
            )}
            {view === 'month' && (
              <MonthGrid
                isAvailable={(of) =>
                  toDay({ day: daysIn(year, of), month: of, year }) >= min &&
                  toDay({ day: 1, month: of, year }) <= max
                }
                label={labels.month}
                month={month}
                onPick={(of) => showMonth(of - month)}
                words={words}
              />
            )}
            {view === 'year' && (
              <YearList
                first={firstYear}
                label={labels.year}
                last={lastYear}
                onPick={setTurnedTo}
                wheel
                words={words}
                year={turnedTo}
              />
            )}
          </Box>
        </Box>
        <Flex
          flexShrink="0"
          justifyContent="flex-end"
          px="10px"
          styleOrder={1}
          // Its place stays as years and months are there, so that nothing moves
          visibility={view === 'day' ? 'visible' : 'hidden'}
        >
          <ShortcutButton
            onClick={() => {
              seeksRef.current = 'step'
              setDraft(NOTHING)
              setStep('start')
            }}
          >
            {labels.reset}
          </ShortcutButton>
          <ShortcutButton
            main
            onClick={() => {
              if (cursor !== now) seeksRef.current = 'today'
              setCursor(now)
            }}
          >
            {labels.today}
          </ShortcutButton>
        </Flex>
      </Flex>
      <Flex flexShrink="0" gap="10px" p="10px 10px 0" styleOrder={1}>
        <Button
          className={button()}
          onClick={
            view !== 'day'
              ? () => setView('day')
              : step === 'end'
                ? () => goTo('start')
                : onCancel
          }
        >
          {view !== 'day'
            ? labels.back
            : step === 'end'
              ? labels.previous
              : labels.cancel}
        </Button>
        {view === 'year' && (
          <Button
            className={button()}
            onClick={() => showMonth((turnedTo - year) * 12)}
            variant="primary"
          >
            {labels.confirm}
          </Button>
        )}
        {view === 'day' && (
          <Button
            className={button()}
            disabled={!draft[step] && !empties}
            onClick={() =>
              step === 'start' && !empties ? goTo('end') : onPick(draft)
            }
            variant="primary"
          >
            {step === 'start' && !empties ? labels.next : labels.done}
          </Button>
        )}
      </Flex>
    </Flex>
  )
}
