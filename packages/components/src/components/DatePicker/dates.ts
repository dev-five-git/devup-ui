/** A day as `2026-12-22`, which sorts by date and has no time zone */
export type Day = string

export interface DateParts {
  year: number
  /** From 1 to 12 */
  month: number
  day: number
}

const pad = (value: number, length: number) =>
  String(value).padStart(length, '0')

export function toDay({ year, month, day }: DateParts): Day {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`
}

/** What is between the parts of a day where it is written for people */
export type Separator = '-' | '.' | '/'

/** A day as people read it, such as `2026.12.22` */
export function writtenDay(day: Day, separator: Separator = '-'): string {
  return day.split('-').join(separator)
}

/** A date in UTC, where every day has 24 hours. `Date.UTC` takes the years before 100 for those of the last century */
function utc(year: number, month: number, day: number): Date {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date
}

export function daysIn(year: number, month: number): number {
  return utc(year, month + 1, 0).getUTCDate()
}

/** The parts of a day, unless there is no such day */
export function partsOf(day: Day | undefined): DateParts | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '')
  if (!match) return undefined
  const [year, month, date] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ]
  const exists =
    year > 0 &&
    month >= 1 &&
    month <= 12 &&
    date >= 1 &&
    date <= daysIn(year, month)
  return exists ? { year, month, day: date } : undefined
}

/** The day some days later, or earlier */
export function addDays(day: Day, count: number): Day {
  const parts = partsOf(day)!
  const date = utc(parts.year, parts.month, parts.day + count)
  return toDay({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  })
}

/** Days from one to another */
export function daysBetween(from: Day, to: Day): number {
  const [first, last] = [from, to].map((day) => {
    const parts = partsOf(day)!
    return utc(parts.year, parts.month, parts.day).getTime()
  }) as [number, number]
  return (last - first) / (24 * 60 * 60 * 1000)
}

/** The first day of the month of a day */
export function monthOf(day: Day): Day {
  return `${day.slice(0, 8)}01`
}

/** The same day some months later, or earlier, or the last one of a shorter month */
export function addMonths(day: Day, count: number): Day {
  const parts = partsOf(day)!
  const months = parts.year * 12 + parts.month - 1 + count
  const year = Math.floor(months / 12)
  const month = (months % 12) + 1
  return toDay({ year, month, day: Math.min(parts.day, daysIn(year, month)) })
}

/** From 0 on Sunday to 6 on Saturday */
export function weekday(day: Day): number {
  const parts = partsOf(day)!
  return utc(parts.year, parts.month, parts.day).getUTCDay()
}

/** The most weeks a month touches. All months have as many, so that nothing under or over them moves */
const WEEKS = 6

/** The weeks of a month, along with the days before and after it that fill them */
export function weeksOf(year: number, month: number, weekStart = 0): Day[][] {
  const first = toDay({ year, month, day: 1 })
  const before = (weekday(first) - weekStart + 7) % 7
  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_day, index) =>
      addDays(first, week * 7 + index - before),
    ),
  )
}

/** The closest day there is to pick */
export function clampDay(day: Day, min?: Day, max?: Day): Day {
  if (min && day < min) return min
  if (max && day > max) return max
  return day
}

/** The day a key moves to in a calendar, if it is one that moves */
export function dayByKey(
  day: Day,
  { key, shiftKey }: { key: string; shiftKey: boolean },
  weekStart: number,
): Day | undefined {
  const inWeek = (weekday(day) - weekStart + 7) % 7
  const moves: Record<string, () => Day> = {
    ArrowLeft: () => addDays(day, -1),
    ArrowRight: () => addDays(day, 1),
    ArrowUp: () => addDays(day, -7),
    ArrowDown: () => addDays(day, 7),
    Home: () => addDays(day, -inWeek),
    End: () => addDays(day, 6 - inWeek),
    PageUp: () => addMonths(day, shiftKey ? -12 : -1),
    PageDown: () => addMonths(day, shiftKey ? 12 : 1),
  }
  return moves[key]?.()
}

/** Today where the user is */
export function today(now = new Date()): Day {
  return toDay({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  })
}
