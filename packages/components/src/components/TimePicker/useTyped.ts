import { useState } from 'react'

import type { Time } from './times'
import {
  BLANK,
  type Clock,
  halved,
  isBlank,
  isWhole,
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
  /** Why a time cannot be picked, if so */
  problemOf: (time: Time) => Problem | undefined
  /** Called with the time once a whole one is written, or with nothing once nothing is */
  onChange: (time: Time | undefined) => void
}

/** What is written in the parts of a field, which is its value only once it is a time that can be picked */
export function useTyped({
  value,
  clock,
  problemOf,
  onChange,
}: UseTypedOptions) {
  const [typed, setTyped] = useState(() => typedOf(value, clock))
  const [problem, setProblem] = useState<Problem>()
  const [last, setLast] = useState({ ...clock, value })

  const restore = () => {
    setTyped(typedOf(value, clock))
    setProblem(undefined)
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

  const write = (parts: Typed) => {
    const next = halved(parts, clock)
    setTyped(next)
    if (!isWhole(next, clock)) {
      setProblem(undefined)
      if (isBlank(next) && value !== undefined) onChange(undefined)
      return
    }
    const time = timeOf(next, clock)
    const found = time === undefined ? 'missing' : problemOf(time)
    setProblem(found)
    if (time !== undefined && !found && time !== value) onChange(time)
  }

  return {
    typed,
    problem,
    restore,
    write,
    /** Fills up the parts as one is left, and brings the value back where the field is left without a time of its own */
    leave: (outside: boolean) => {
      const next = settled(typed, clock, outside)
      const changed = JSON.stringify(next) !== JSON.stringify(typed)
      if (changed) write(next)
      if (!outside) return
      if (isBlank(next)) setTyped(BLANK)
      // Its owner did not take the time, or there is only a part of one
      else if (!isWhole(next, clock) || (!changed && !problem)) restore()
    },
  }
}
