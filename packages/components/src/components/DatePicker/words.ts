import { type Day, partsOf } from './dates'

/** The names of days, months and years in a language */
export function wordsOf(locale: string) {
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: 'UTC',
    })
    return (year: number, month = 1, day = 1) => {
      const date = new Date(0)
      date.setUTCFullYear(year, month - 1, day)
      return format.format(date)
    }
  }
  const month = writer({ month: 'short' })
  const full = writer({ dateStyle: 'full' })
  const brief = writer({ day: 'numeric', month: 'short', year: 'numeric' })
  const ofDay = (write: typeof full, value: Day) => {
    const { year, month: monthOf, day } = partsOf(value)!
    return write(year, monthOf, day)
  }
  // 2023 began on a Sunday
  const weekday = writer({ weekday: 'short' })
  const longWeekday = writer({ weekday: 'long' })

  return {
    year: writer({ year: 'numeric' }),
    month: (value: number) => month(2023, value),
    monthOfYear: writer({ month: 'long', year: 'numeric' }),
    weekday: (value: number) => weekday(2023, 1, value + 1),
    longWeekday: (value: number) => longWeekday(2023, 1, value + 1),
    full: (value: Day) => ofDay(full, value),
    brief: (value: Day) => ofDay(brief, value),
  }
}

export type Words = ReturnType<typeof wordsOf>
