import { type Day, daysBetween } from '../DatePicker/dates'

/** From a day to another one, or the same. A day that is missing is an empty string */
export interface Period {
  start: Day
  end: Day
}

export type Side = keyof Period

export const NOTHING: Period = { start: '', end: '' }

export const isSame = (one: Period, other: Period) =>
  one.start === other.start && one.end === other.end

/** The one day there is of a period that misses the other */
export function anchorOf({ start, end }: Period): Day {
  return start && end ? '' : start || end
}

/** The period between two days, whichever is first */
export function between(one: Day, other: Day): Period {
  return one < other ? { start: one, end: other } : { start: other, end: one }
}

/** How many days it has, with the first and the last one */
export function lengthOf({ start, end }: Period): number {
  return daysBetween(start, end) + 1
}

export function includes({ start, end }: Period, day: Day): boolean {
  return !!start && !!end && day >= start && day <= end
}

/** The period after a day is picked: the other end of one that misses it, or the start of a new one */
export function picked(period: Period, day: Day): Period {
  const anchor = anchorOf(period)
  return anchor ? between(anchor, day) : { start: day, end: '' }
}

/** The period with another day at a side. A start lets go of an end it is too late or too early for */
export function withSide(
  { start, end }: Period,
  side: Side,
  day: Day,
  maxDays: number,
): Period {
  if (side === 'end') return { start, end: day }
  const fits = !!end && day <= end && lengthOf({ start: day, end }) <= maxDays
  return { start: day, end: fits ? end : '' }
}
