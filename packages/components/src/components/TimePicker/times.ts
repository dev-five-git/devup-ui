/** A time as the seconds since midnight */
export type Time = number

export interface TimeParts {
  /** From 0 to 23 */
  hour: number
  minute: number
  second: number
}

/** The times there are to pick from */
export interface Limits {
  min: Time
  max: Time
  /** Minutes from one to the next. An hour begins with one */
  step: number
}

export const LAST: Time = 24 * 60 * 60 - 1

export const pad = (value: number) => String(value).padStart(2, '0')

export function toTime({ hour, minute, second }: TimeParts): Time {
  return (hour * 60 + minute) * 60 + second
}

export function partsOf(time: Time): TimeParts {
  return {
    hour: Math.floor(time / 3600),
    minute: Math.floor(time / 60) % 60,
    second: time % 60,
  }
}

/** The time `15:43` or `15:43:11` stands for, unless there is no such time */
export function readTime(text: string | undefined): Time | undefined {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(text ?? '')
  if (!match) return undefined
  const [hour = 0, minute = 0, second = 0] = match
    .slice(1)
    .map((part) => Number(part ?? 0))
  return toTime({ hour, minute, second })
}

export function writeTime(time: Time, seconds: boolean): string {
  const { hour, minute, second } = partsOf(time)
  return [hour, minute, ...(seconds ? [second] : [])].map(pad).join(':')
}

/** Why a time cannot be picked, if so: it is too early or late, or between two there are */
export function refusal(
  time: Time,
  { min, max, step }: Limits,
): 'range' | 'step' | undefined {
  if (time < min || time > max) return 'range'
  return partsOf(time).minute % step ? 'step' : undefined
}

/** The closest time there is to pick, and the later one of two that are as close */
export function nearest(time: Time, limits: Limits): Time {
  const within = Math.min(Math.max(time, limits.min), limits.max)
  if (!refusal(within, limits)) return within
  const minute = within - (within % 60)
  for (let away = 0; away <= LAST; away += 60) {
    for (const near of [minute + away, minute - away]) {
      if (!refusal(near, limits)) return near
    }
  }
  return within
}

/** The time it is, to the minute, or the closest one there is to pick */
export function timeNow(limits: Limits, now = new Date()): Time {
  return nearest(
    toTime({ hour: now.getHours(), minute: now.getMinutes(), second: 0 }),
    limits,
  )
}
