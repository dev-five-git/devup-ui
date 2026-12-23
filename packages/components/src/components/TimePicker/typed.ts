import { pad, partsOf, type Time, toTime } from './times'

export type Segment = 'hour' | 'minute' | 'second'
export type Period = 'am' | 'pm'

/** What is written in each part of a field. The half of the day is not picked until it is pressed, or the hour is whole */
export interface Typed extends Record<Segment, string> {
  period: Period | ''
}

export interface Clock {
  /** Whether hours go to 12, twice a day */
  hour12: boolean
  seconds: boolean
}

const SEGMENTS: Segment[] = ['hour', 'minute', 'second']
/** The numbers a time has */
export const partsWith = (seconds: boolean) =>
  seconds ? SEGMENTS : SEGMENTS.slice(0, 2)
/** The highest first digit another one can follow. 15 is typed for 3 in the afternoon as well */
const LEAD: Record<Segment, number> = { hour: 2, minute: 5, second: 5 }

export const BLANK: Typed = { period: '', hour: '', minute: '', second: '' }

export function typedOf(
  time: Time | undefined,
  { hour12, seconds }: Clock,
): Typed {
  if (time === undefined) return BLANK
  const { hour, minute, second } = partsOf(time)
  return {
    period: hour < 12 ? 'am' : 'pm',
    hour: pad(hour12 ? hour % 12 || 12 : hour),
    minute: pad(minute),
    // Nothing, where there is no part for it
    second: seconds ? pad(second) : '',
  }
}

/** What a part holds as it is typed: digits alone, with a zero before one no other can follow */
export function digitsOf(segment: Segment, text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 2)
  return digits.length === 1 && Number(digits) > LEAD[segment]
    ? `0${digits}`
    : digits
}

/** The parts with an hour of the whole day read as one of its half, as 15 is 3 in the afternoon and 0 is 12 at night */
export function halved(typed: Typed, { hour12 }: Clock): Typed {
  const { period, hour } = typed
  if (hour.length < 2) return typed
  const value = Number(hour)
  if (hour12) {
    if (value === 0) return { ...typed, period: 'am', hour: '12' }
    if (value > 12 && value < 24) {
      return { ...typed, period: 'pm', hour: pad(value - 12) }
    }
  }
  // 12 alone is noon: midnight would go unseen
  return { ...typed, period: period || (value === 12 ? 'pm' : 'am') }
}

/** What the parts hold once they are left: `3` is `03`, and an hour alone is one to the minute */
export function settled(
  typed: Typed,
  { seconds }: Clock,
  outside: boolean,
): Typed {
  const next = { ...typed }
  for (const segment of partsWith(seconds)) {
    if (next[segment]) next[segment] = next[segment].padStart(2, '0')
    else if (outside && next.hour) next[segment] = '00'
  }
  return next
}

/** Whether every part has all its digits */
export function isWhole(typed: Typed, { seconds }: Clock): boolean {
  return partsWith(seconds).every((segment) => typed[segment].length === 2)
}

export function isBlank(typed: Typed): boolean {
  return SEGMENTS.every((segment) => !typed[segment])
}

/** The time that is written, if there is such a time */
export function timeOf(typed: Typed, { hour12 }: Clock): Time | undefined {
  const [hour, minute, second] = SEGMENTS.map((segment) =>
    Number(typed[segment]),
  ) as [number, number, number]
  if (hour > (hour12 ? 12 : 23) || minute > 59 || second > 59) return undefined
  return toTime({
    hour: hour12 ? (hour % 12) + (typed.period === 'pm' ? 12 : 0) : hour,
    minute,
    second,
  })
}

/** The time in a text that is pasted, such as `15:43` or `3:43 PM` */
export function pastedTime(
  text: string,
  clock: Clock,
  words: Record<Period, string>,
): Typed | undefined {
  const match = /(\d{1,2})\D+(\d{1,2})(?:\D+(\d{1,2}))?/.exec(text)
  if (!match) return undefined
  const [, hour = '', minute = '', second = '00'] = match
  const says = (period: Period, short: RegExp) =>
    text.toLowerCase().includes(words[period].toLowerCase()) || short.test(text)
  const later = says('pm', /p\.?m/i)
  const half = later || says('am', /a\.?m/i)
  const of = half ? (Number(hour) % 12) + (later ? 12 : 0) : Number(hour)
  const time = timeOf(
    { period: '', hour: String(of), minute, second },
    { hour12: false, seconds: true },
  )
  return time === undefined ? undefined : typedOf(time, clock)
}

/** What a part holds after an arrow key, going around at the end */
export function stepped(
  segment: Segment,
  text: string,
  by: 1 | -1,
  start: string,
  { hour12 }: Clock,
  minuteStep: number,
): string {
  if (!text) return start
  const [least, most, step] = {
    hour: hour12 ? [1, 12, 1] : [0, 23, 1],
    minute: [0, 59 - (59 % minuteStep), minuteStep],
    second: [0, 59, 1],
  }[segment] as [number, number, number]
  // To the next one there is, where it is between two
  const at = Number(text) / step
  const next = (by > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) * step
  return pad(next > most ? least : next < least ? most : next)
}
