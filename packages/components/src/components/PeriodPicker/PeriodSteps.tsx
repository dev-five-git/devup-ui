import { Box, css, Flex } from '@devup-ui/react'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'

import { cutHalfway } from '../../utils/cutHalfway'
import { mergeRefs } from '../../utils/dom'
import { pageFont } from '../../utils/pageFont'
import { slimScrollbar, useScrollbar } from '../../utils/scrollbar'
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
  type Separator,
  toDay,
  today,
  writtenDay,
} from '../DatePicker/dates'
import { MonthGrid } from '../DatePicker/MonthGrid'
import { wordsOf } from '../DatePicker/words'
import { YearList } from '../DatePicker/YearList'
import { lengthOf, NOTHING, type Period, type Side, withSide } from './period'
import type { PeriodProps } from './PeriodCalendar'
import { PeriodMonth } from './PeriodMonth'
import { ShortcutButton } from './ShortcutButton'

/** What scrolls of the steps: the calendar, or all but the buttons on a very low screen */
const scrollerOf = (area: HTMLElement, calendar: HTMLElement) =>
  getComputedStyle(calendar).overflowY === 'auto' ? calendar : area

const button = () => css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })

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
  separator,
  onCancel,
  onPick,
}: PeriodProps & {
  separator?: Separator
  onPick: (period: Period) => void
}) {
  const words = useMemo(() => wordsOf(locale), [locale])
  const now = clampDay(today(), min, max)
  const [step, setStep] = useState<Side>('start')
  const [draft, setDraft] = useState(value)
  const [cursor, setCursor] = useState(value.start || now)
  const [view, setView] = useState<CalendarView>('day')
  const { year, month } = partsOf(cursor)!
  const [turnedTo, setTurnedTo] = useState(year)
  const areaRef = useRef<HTMLDivElement>(null)
  const areaScrollbarRef = useScrollbar()
  const scrollbarRef = useScrollbar()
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
    // The names of the weekdays stay over the days
    const over =
      calendar.querySelector<HTMLElement>('[role=row]')?.offsetHeight ?? 0
    const [below, above] = [
      own!.bottom - seen!.bottom,
      seen!.top + over - own!.top,
    ]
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
    const locked = side === 'end' && !draft.start
    return (
      <Box
        key={side}
        aria-current={current ? 'step' : undefined}
        aria-label={day ? `${labels[side]}, ${words.full(day)}` : labels[side]}
        as="button"
        bg="transparent"
        border="none"
        className={pageFont}
        color="inherit"
        cursor={locked ? 'not-allowed' : 'pointer'}
        disabled={locked}
        minW="0"
        onClick={() => goTo(side)}
        outline="none"
        p="0"
        styleOrder={1}
        textAlign="left"
        type="button"
      >
        <Box
          as="span"
          color={
            current
              ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
              : 'var(--caption, light-dark(#595963, #D4D4D9))'
          }
          display="block"
          fontSize="12px"
          letterSpacing="-0.01em"
          lineHeight="16px"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
        >
          {labels[side]}
        </Box>
        <Box
          as="span"
          bg={
            current
              ? 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
              : 'var(--stepBackground, light-dark(#F4F4F6, #101015))'
          }
          border="1px solid"
          borderColor={
            current
              ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))'
              : 'var(--border, light-dark(#E6E6E9, #43434C))'
          }
          borderRadius="8px"
          boxSizing="border-box"
          color={
            current
              ? day
                ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
              : 'var(--caption, light-dark(#595963, #D4D4D9))'
          }
          display="block"
          fontSize="14px"
          h="40px"
          letterSpacing="-0.02em"
          lineHeight="38px"
          mt="4px"
          overflow="hidden"
          px="11px"
          selectors={{
            // Shadows are not drawn in forced colors, where the outline is
            'button:focus-visible > &': {
              borderColor:
                'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              boxShadow:
                '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              outline: '2px solid transparent',
            },
            '&:lang(ja)': { letterSpacing: '0' },
          }}
          styleOrder={1}
          whiteSpace="nowrap"
        >
          {writtenDay(day || 'YYYY-MM-DD', separator)}
        </Box>
      </Box>
    )
  }

  return (
    <Flex
      flexDirection="column"
      // Under the 48px that a sheet leaves, its handle and the room over and under this
      maxH="calc(100dvh - 112px - env(safe-area-inset-bottom))"
      styleOrder={1}
    >
      <Flex
        ref={mergeRefs(areaRef, areaScrollbarRef)}
        _media={{
          // So low that days and buttons that stay would leave no room for a calendar
          '(max-height: 479px)': {
            display: 'block',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
          },
        }}
        className={slimScrollbar}
        flexDirection="column"
        minH="0"
        // A scrollbar is in the room beside it
        mr="-12px"
        pr="max(0px, calc(12px - 1px * var(--scrollbar, 0)))"
        styleOrder={1}
      >
        <Box
          display="grid"
          flexShrink="0"
          gap="8px"
          gridTemplateColumns="repeat(2, minmax(0, 1fr))"
          styleOrder={1}
        >
          {box('start')}
          {box('end')}
        </Box>
        <Flex
          flexDirection="column"
          gap="8px"
          minH="0"
          mt="16px"
          // As wide as its days, in the middle
          mx="max(0px, (100% - 280px) / 2)"
          onKeyDown={handleKeyDown}
          styleOrder={1}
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
          {/* This alone scrolls on a low screen, with 4px for the ring around a day */}
          <Box
            ref={mergeRefs(calendarRef, scrollbarRef)}
            _media={{ '(max-height: 479px)': { overflowY: 'visible' } }}
            className={slimScrollbar}
            minH="0"
            ml="-4px"
            mr="-12px"
            overflowY="auto"
            overscrollBehavior="contain"
            pb="4px"
            pl="4px"
            pr="max(0px, calc(12px - 1px * var(--scrollbar, 0)))"
            pt="0"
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
                touch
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
                touch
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
        </Flex>
        <Flex
          flexShrink="0"
          justifyContent="flex-end"
          // 8px under the days, of which 4px are theirs
          mt="4px"
          mx="max(0px, (100% - 280px) / 2)"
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
      <Flex flexShrink="0" gap="8px" pt="16px" styleOrder={1}>
        <Button
          className={button()}
          onClick={
            view !== 'day'
              ? () => setView('day')
              : step === 'end'
                ? () => goTo('start')
                : onCancel
          }
          size="lg"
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
            size="lg"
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
            size="lg"
            variant="primary"
          >
            {step === 'start' && !empties ? labels.next : labels.done}
          </Button>
        )}
      </Flex>
    </Flex>
  )
}
