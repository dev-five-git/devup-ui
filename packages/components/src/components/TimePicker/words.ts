import { pad, partsOf, type Time } from './times'
import type { Clock, Period } from './typed'

export interface Units {
  hourUnit: string
  minuteUnit: string
  secondUnit: string
}

export interface Words extends Record<Period, string> {
  /** Whether the half of the day is before the hour, as in Korean */
  periodFirst: boolean
}

/** The names of the halves of a day in a language, and where they go */
export function wordsOf(locale: string): Words {
  const format = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    hour12: true,
    timeZone: 'UTC',
  })
  const parts = (hour: number) =>
    format.formatToParts(new Date(Date.UTC(2000, 0, 1, hour)))
  const [morning, afternoon] = [parts(9), parts(15)]
  const text = (of: Intl.DateTimeFormatPart[], other: string) =>
    of.find(({ type }) => type === 'dayPeriod')?.value ?? other
  const types = morning.map(({ type }) => type)

  return {
    am: text(morning, 'AM'),
    pm: text(afternoon, 'PM'),
    periodFirst:
      types.includes('dayPeriod') &&
      types.indexOf('dayPeriod') < types.indexOf('hour'),
  }
}

/** A time to read, as `3:43 PM`, or `오후 3시 43분` with units */
export function sayTime(
  time: Time,
  { hour12, seconds }: Clock,
  words: Words,
  units?: Units,
): string {
  const { hour, minute, second } = partsOf(time)
  const parts = [
    hour12 ? String(hour % 12 || 12) : pad(hour),
    pad(minute),
    ...(seconds ? [pad(second)] : []),
  ]
  const text = units
    ? parts
        .map(
          (part, index) =>
            part + [units.hourUnit, units.minuteUnit, units.secondUnit][index]!,
        )
        .join(' ')
    : parts.join(':')
  if (!hour12) return text
  const period = words[hour < 12 ? 'am' : 'pm']
  return words.periodFirst ? `${period} ${text}` : `${text} ${period}`
}
