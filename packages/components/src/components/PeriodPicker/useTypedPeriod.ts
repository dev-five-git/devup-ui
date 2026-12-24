import { useState } from 'react'

import type { Day } from '../DatePicker/dates'
import {
  dayOf,
  isBlank,
  isWhole,
  SEGMENTS,
  settled,
  type Typed,
  typedOf,
} from '../DatePicker/typed'
import type { Problem as DayProblem } from '../DatePicker/useTyped'
import { isSame, lengthOf, NOTHING, type Period, type Side } from './period'

/** Why a period that is written is not taken: one of its days is not, it ends before it starts, or it is too long */
export type Problem = DayProblem | 'order' | 'length'

export type TypedPeriod = Record<Side, Typed>

const SIDES: Side[] = ['start', 'end']

const typedPeriod = ({ start, end }: Period): TypedPeriod => ({
  start: typedOf(start),
  end: typedOf(end),
})

interface UseTypedPeriodOptions {
  value: Period
  /** The last year there is to pick */
  lastYear: number
  maxDays: number
  /** Whether there is a calendar, where days that are picked wait to be confirmed */
  open: boolean
  /** Why a day cannot be picked, if so */
  problemOf: (day: Day) => DayProblem | undefined
  /** Called with a period once a whole one is written, or with nothing once nothing is */
  onChange: (period: Period) => void
}

/** What is written in the parts of both days, which is the value only once it is a period that can be picked */
export function useTypedPeriod({
  value,
  lastYear,
  maxDays,
  open,
  problemOf,
  onChange,
}: UseTypedPeriodOptions) {
  const [typed, setTyped] = useState(() => typedPeriod(value))
  // Whether what is there was picked in the calendar, and not typed
  const [waits, setWaits] = useState(false)
  const [last, setLast] = useState(value)

  const restore = () => {
    setTyped(typedPeriod(value))
    setWaits(false)
  }
  // Changed by its owner, or let go of by a calendar
  if (!isSame(value, last)) {
    setLast(value)
    restore()
  } else if (waits && !open) restore()

  const read = (of: TypedPeriod) => {
    const period = { ...NOTHING }
    let problem: Problem | undefined
    let at: Side | undefined
    for (const side of SIDES) {
      if (!isWhole(of[side])) continue
      const day = dayOf(of[side])
      const found = day ? problemOf(day) : 'missing'
      if (!found) period[side] = day!
      else if (!problem) [problem, at] = [found, side]
    }
    if (period.start && period.end) {
      if (period.end < period.start) problem = 'order'
      else if (lengthOf(period) > maxDays) problem = 'length'
      if (problem) [period.end, at] = ['', 'end']
    }
    return {
      /** The days that can be picked among those that are written */
      period,
      problem,
      /** The side with the problem */
      at,
      /** Whether it can be a value: a period, or nothing at all */
      done:
        !problem &&
        ((!!period.start && !!period.end) ||
          SIDES.every((side) => isBlank(of[side]))),
    }
  }
  const reading = read(typed)

  const write = (next: TypedPeriod) => {
    setTyped(next)
    setWaits(false)
    const { done, period } = read(next)
    if (done && !isSame(period, value)) onChange(period)
  }

  return {
    ...reading,
    typed,
    restore,
    write: (side: Side, parts: Typed) => write({ ...typed, [side]: parts }),
    /** Writes days that are picked in a calendar, which are not the value yet */
    put: (period: Period) => {
      setTyped(typedPeriod(period))
      setWaits(true)
    },
    /** Fills up the part that is left, and brings the value back where all of it is left without a period of its own */
    leave: (outside: boolean) => {
      const next = { ...typed }
      for (const side of SIDES) {
        next[side] = { ...typed[side] }
        for (const segment of SEGMENTS) {
          next[side][segment] = settled(segment, typed[side][segment], lastYear)
        }
      }
      const changed = JSON.stringify(next) !== JSON.stringify(typed)
      // Days that are picked have all their digits
      if (changed) write(next)
      if (!outside || waits) return
      const { done, problem } = read(next)
      // Its owner did not take the period, or there is only a part of one
      if (!problem && (!done || !changed)) restore()
    },
  }
}
