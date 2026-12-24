import { useState } from 'react'

import type { Time } from './times'
import {
  BLANK,
  type Clock,
  halved,
  isBlank,
  isWhole,
  partsWith,
  type Segment,
  settled,
  timeOf,
  type Typed,
  typedOf,
} from './typed'

/** Why a time that is written is not taken: there is no such time, it is too early or late, or between two there are */
export type Problem = 'missing' | 'range' | 'step'

interface UseTypedOptions {
  value: Time | undefined
  clock: Clock
  /** Whether the half of the day is written after the numbers */
  periodLast: boolean
  /** Why a time cannot be picked, if so */
  problemOf: (time: Time) => Problem | undefined
  /** Called with the time once a whole one is written, or with nothing once nothing is */
  onChange: (time: Time | undefined) => void
}

/** What is written in the parts of a field, which is its value only once it is a time that can be picked */
export function useTyped({
  value,
  clock,
  periodLast,
  problemOf,
  onChange,
}: UseTypedOptions) {
  const [typed, setTyped] = useState(() => typedOf(value, clock))
  const [wrong, setWrong] = useState<Problem>()
  // Not before someone is through with the numbers, or with all of it: 3 may be on the way to 3 in the afternoon
  const [through, setThrough] = useState<'numbers' | 'all'>()
  const lastNumber = partsWith(clock.seconds).at(-1)!
  const [last, setLast] = useState({ ...clock, value })

  const restore = () => {
    setTyped(typedOf(value, clock))
    setWrong(undefined)
  }
  // Picked in the sheet, or changed by its owner
  if (
    value !== last.value ||
    clock.hour12 !== last.hour12 ||
    clock.seconds !== last.seconds
  ) {
    setLast({ ...clock, value })
    restore()
  }

  const write = (parts: Typed, upTo?: Segment | 'period') => {
    const next = halved(parts, clock)
    setTyped(next)
    setThrough(
      upTo === (periodLast ? 'period' : lastNumber)
        ? 'all'
        : upTo === lastNumber
          ? 'numbers'
          : undefined,
    )
    if (!isWhole(next, clock)) {
      setWrong(undefined)
      if (isBlank(next) && value !== undefined) onChange(undefined)
      return
    }
    const time = timeOf(next, clock)
    const found = time === undefined ? 'missing' : problemOf(time)
    setWrong(found)
    if (time !== undefined && !found && time !== value) onChange(time)
  }

  return {
    typed,
    /** What is wrong with it, whether it is told or not */
    wrong,
    /** What is wrong with it, once it is written up to the end of that, or left. The half of the day may make a time early enough */
    problem:
      through === 'all' || (through === 'numbers' && wrong !== 'range')
        ? wrong
        : undefined,
    tell: () => setThrough('all'),
    restore,
    write,
    /** Fills up the parts as one is left, and brings the value back where the field is left without a time of its own */
    leave: (outside: boolean) => {
      const next = settled(typed, clock, outside)
      const changed = JSON.stringify(next) !== JSON.stringify(typed)
      if (changed) {
        write(
          next,
          next[lastNumber] === typed[lastNumber] ? undefined : lastNumber,
        )
      }
      if (!outside) return
      if (isBlank(next)) setTyped(BLANK)
      // Its owner did not take the time, or there is only a part of one
      else if (!isWhole(next, clock) || (!changed && !wrong)) restore()
    },
  }
}
