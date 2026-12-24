import { useState } from 'react'

import type { Day } from '../DatePicker/dates'
import {
  dayOf,
  isBlank,
  isWhole,
  type Segment,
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

/** What there is to tell of: a day at each side, and both of them together */
type Topic = Side | 'both'

const TOLD: Record<Topic, boolean> = { both: true, end: true, start: true }
const UNTOLD: Record<Topic, boolean> = { both: false, end: false, start: false }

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
  // Not before someone is through with it: a year may be on the way to another one
  const [told, setTold] = useState(UNTOLD)
  const [last, setLast] = useState(value)

  const restore = () => {
    setTyped(typedPeriod(value))
    setWaits(false)
    setTold(UNTOLD)
  }
  // Changed by its owner, or let go of by a calendar
  if (!isSame(value, last)) {
    setLast(value)
    restore()
  } else if (waits && !open) restore()

  const read = (of: TypedPeriod) => {
    const period = { ...NOTHING }
    const wrong: { problem: Problem; at: Side; topic: Topic }[] = []
    for (const side of SIDES) {
      if (!isWhole(of[side])) continue
      const day = dayOf(of[side])
      const problem = day ? problemOf(day) : 'missing'
      if (problem) wrong.push({ at: side, problem, topic: side })
      else period[side] = day!
    }
    if (period.start && period.end) {
      const problem =
        period.end < period.start
          ? 'order'
          : lengthOf(period) > maxDays
            ? 'length'
            : undefined
      if (problem) {
        wrong.push({ at: 'end', problem, topic: 'both' })
        period.end = ''
      }
    }
    return {
      /** The days that can be picked among those that are written */
      period,
      /** What is wrong with it, and the side it is at, whether it is told or not */
      wrong,
      /** Whether it can be a value: a period, or nothing at all */
      done:
        !wrong.length &&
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
    /** What is wrong with it, once it is written up to the end of that, or left */
    told: reading.wrong.find(({ topic }) => told[topic]),
    tell: () => setTold(TOLD),
    typed,
    restore,
    write: (side: Side, parts: Typed, upTo: Segment) => {
      const through = upTo === 'day'
      setTold({
        ...told,
        [side]: through,
        // The end is the last of both. One that was told of is so until it is right
        both: through && (side === 'end' || told.both),
      })
      write({ ...typed, [side]: parts })
    },
    /** Writes days that are picked in a calendar, which are not the value yet */
    put: (period: Period) => {
      setTyped(typedPeriod(period))
      setWaits(true)
      setTold(UNTOLD)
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
      const { done, wrong } = read(next)
      // Its owner did not take the period, or there is only a part of one
      if (!wrong.length && (!done || !changed)) restore()
    },
  }
}
