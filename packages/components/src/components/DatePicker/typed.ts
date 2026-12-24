import { type Day, daysIn, partsOf, toDay } from './dates'

export type Segment = 'year' | 'month' | 'day'

/** What is written in each part of a field */
export type Typed = Record<Segment, string>

export const SEGMENTS: Segment[] = ['year', 'month', 'day']
export const LENGTH: Record<Segment, number> = { year: 4, month: 2, day: 2 }
/** The highest first digit another one can follow */
const LEAD: Record<Segment, number> = { year: 9, month: 1, day: 3 }

export function typedOf(value: Day): Typed {
  const [year = '', month = '', day = ''] = partsOf(value)
    ? value.split('-')
    : []
  return { year, month, day }
}

/** What a part holds as it is typed: digits alone, with a zero before one no other can follow */
export function digitsOf(segment: Segment, text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, LENGTH[segment])
  return digits.length === 1 && Number(digits) > LEAD[segment]
    ? digits.padStart(LENGTH[segment], '0')
    : digits
}

/** What a part holds once it is left: `3` is `03`, and `26` is 2026, or `99` is 1999 where 2099 is past the last year there is */
export function settled(
  segment: Segment,
  text: string,
  lastYear = 9999,
): string {
  if (!text) return ''
  if (segment === 'year' && text.length === 2) {
    return Number(`20${text}`) > lastYear ? `19${text}` : `20${text}`
  }
  return text.padStart(LENGTH[segment], '0')
}

/** Whether every part has all its digits */
export function isWhole(typed: Typed): boolean {
  return SEGMENTS.every((segment) => typed[segment].length === LENGTH[segment])
}

export function isBlank(typed: Typed): boolean {
  return SEGMENTS.every((segment) => !typed[segment])
}

/** The day that is written, if there is such a day */
export function dayOf({ year, month, day }: Typed): Day | undefined {
  const written = `${year}-${month}-${day}`
  return partsOf(written) && written
}

/** The day to show for what is written so far: the one that is shown, with the parts that are whole in place of its own */
export function dayNear(typed: Typed, shown: Day): Day {
  const [year, month, day] = SEGMENTS.map((segment) =>
    typed[segment].length === LENGTH[segment] ? Number(typed[segment]) : 0,
  ) as [number, number, number]
  const parts = partsOf(shown)!
  const near = {
    year: year || parts.year,
    month: month >= 1 && month <= 12 ? month : parts.month,
  }
  return toDay({
    ...near,
    day: Math.min(day || parts.day, daysIn(near.year, near.month)),
  })
}

/** The date in a text that is pasted, such as `2026. 1. 5.` or `20260105` */
export function pastedDate(text: string): Typed | undefined {
  const match =
    /^\D*(\d{4})\D*(\d{2})\D*(\d{2})\D*$/.exec(text) ??
    /^\D*(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/.exec(text)
  if (!match) return undefined
  const [, year = '', month = '', day = ''] = match
  return { year, month: settled('month', month), day: settled('day', day) }
}

/** What a part holds after an arrow key, going around at the end of the year and the month */
export function stepped(
  segment: Segment,
  text: string,
  by: 1 | -1,
  start: string,
): string {
  if (!text) return start
  const [least, most] = { year: [1, 9999], month: [1, 12], day: [1, 31] }[
    segment
  ] as [number, number]
  const next = Number(text) + by
  const around = next > most ? least : next < least ? most : next
  return String(around).padStart(LENGTH[segment], '0')
}
