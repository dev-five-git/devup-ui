import { useState } from 'react'

import type { Day } from './dates'
import {
  dayOf,
  isBlank,
  isWhole,
  type Segment,
  settled,
  type Typed,
  typedOf,
} from './typed'

/** Why a date that is written is not taken: there is no such day, it is too early or late, or it cannot be picked */
export type Problem = 'missing' | 'range' | 'unavailable'

interface UseTypedOptions {
  value: Day
  /** The last year there is to pick */
  lastYear: number
  /** Why a day cannot be picked, if so */
  problemOf: (day: Day) => Problem | undefined
  /** Called with the day once a whole one is written, or with nothing once nothing is */
  onChange: (day: Day) => void
}

/** What is written in the parts of a field, which is its value only once it is a day that can be picked */
export function useTyped({
  value,
  lastYear,
  problemOf,
  onChange,
}: UseTypedOptions) {
  const [typed, setTyped] = useState(() => typedOf(value))
  const [problem, setProblem] = useState<Problem>()
  const [lastValue, setLastValue] = useState(value)

  const restore = () => {
    setTyped(typedOf(value))
    setProblem(undefined)
  }
  // Picked in the calendar, or changed by its owner
  if (value !== lastValue) {
    setLastValue(value)
    restore()
  }

  const write = (next: Typed) => {
    setTyped(next)
    if (!isWhole(next)) {
      setProblem(undefined)
      if (isBlank(next) && value) onChange('')
      return
    }
    const day = dayOf(next)
    const found = day ? problemOf(day) : 'missing'
    setProblem(found)
    if (day && !found && day !== value) onChange(day)
  }

  return {
    typed,
    problem,
    restore,
    write,
    /** Fills up the part that is left, and brings the value back where the field is left without a day of its own */
    leave: (segment: Segment, outside: boolean) => {
      const text = settled(segment, typed[segment], lastYear)
      const next = { ...typed, [segment]: text }
      if (text !== typed[segment]) write(next)
      if (!outside || isBlank(next)) return
      // Its owner did not take the day, or there is only a part of one
      const refused = text === typed[segment] && !problem
      if (refused || !isWhole(next)) restore()
    },
  }
}
