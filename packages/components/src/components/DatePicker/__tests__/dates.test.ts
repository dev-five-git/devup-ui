import { describe, expect, it } from 'bun:test'

import {
  addDays,
  addMonths,
  clampDay,
  dayByKey,
  daysBetween,
  daysIn,
  monthOf,
  partsOf,
  toDay,
  today,
  weekday,
  weeksOf,
  writtenDay,
} from '../dates'

describe('partsOf', () => {
  it.each([
    ['2024-02-29', { year: 2024, month: 2, day: 29 }],
    ['0099-12-31', { year: 99, month: 12, day: 31 }],
    ['2023-02-29', undefined],
    ['2024-13-01', undefined],
    ['2024-00-10', undefined],
    ['2024-04-31', undefined],
    ['2024-04-00', undefined],
    ['0000-01-01', undefined],
    ['2024-4-1', undefined],
    ['', undefined],
    [undefined, undefined],
  ])('reads %p', (day, parts) => {
    expect(partsOf(day)).toEqual(parts)
    if (parts) expect(toDay(parts)).toBe(day!)
  })
})

describe('writtenDay', () => {
  it.each([
    [undefined, '2024-02-29'],
    ['-', '2024-02-29'],
    ['.', '2024.02.29'],
    ['/', '2024/02/29'],
  ] as const)('has %p between its parts', (separator, text) => {
    expect(writtenDay('2024-02-29', separator)).toBe(text)
  })
})

describe('daysIn', () => {
  it.each([
    [2024, 2, 29],
    [2023, 2, 28],
    [1900, 2, 28],
    [2000, 2, 29],
    [96, 2, 29],
    [2024, 11, 30],
    [2024, 12, 31],
  ])('of %d-%d: %d', (year, month, days) => {
    expect(daysIn(year, month)).toBe(days)
  })
})

describe('moving', () => {
  it.each([
    ['2024-12-31', 1, '2025-01-01'],
    ['2024-03-01', -1, '2024-02-29'],
    ['2024-11-21', 7, '2024-11-28'],
    ['2024-11-21', 0, '2024-11-21'],
  ])('%s by %d days: %s', (day, count, next) => {
    expect(addDays(day, count)).toBe(next)
  })

  it.each([
    ['2024-01-31', 1, '2024-02-29'],
    ['2024-01-15', -1, '2023-12-15'],
    ['2024-12-31', 2, '2025-02-28'],
    ['2024-02-29', 12, '2025-02-28'],
    ['2024-11-21', -23, '2022-12-21'],
  ])('%s by %d months: %s', (day, count, next) => {
    expect(addMonths(day, count)).toBe(next)
  })
})

describe('weeksOf', () => {
  it.each([
    ['of five weeks', 2024, 11, 0, '2024-10-27', '2024-12-07'],
    ['of six weeks', 2024, 6, 0, '2024-05-26', '2024-07-06'],
    ['of four weeks', 2015, 2, 0, '2015-02-01', '2015-03-14'],
    ['with weeks from Monday', 2024, 12, 1, '2024-11-25', '2025-01-05'],
  ])('has six weeks for a month %s', (_, year, month, start, first, last) => {
    const weeks = weeksOf(year, month, start)
    expect(weeks).toHaveLength(6)
    expect(weeks[0]?.[0]).toBe(first)
    expect(weeks.at(-1)?.at(-1)).toBe(last)
    for (const week of weeks) {
      expect(week).toHaveLength(7)
      expect(weekday(week[0]!)).toBe(start)
    }
  })
})

describe('clampDay', () => {
  it.each([
    ['2024-11-21', undefined, undefined, '2024-11-21'],
    ['2024-11-21', '2024-12-01', undefined, '2024-12-01'],
    ['2024-11-21', undefined, '2024-10-31', '2024-10-31'],
    ['2024-11-21', '2024-11-21', '2024-11-21', '2024-11-21'],
  ])('%s from %p to %p: %s', (day, min, max, closest) => {
    expect(clampDay(day, min, max)).toBe(closest)
  })
})

describe('today', () => {
  it('is the day on the clock of the user', () => {
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(partsOf(today())).toBeDefined()
  })
})

describe('daysBetween', () => {
  it.each([
    ['2024-10-30', '2024-11-12', 13],
    ['2024-02-28', '2024-03-01', 2],
    ['2024-11-12', '2024-11-12', 0],
    ['2024-11-12', '2024-11-10', -2],
  ])('from %s to %s are %d', (from, to, days) => {
    expect(daysBetween(from, to)).toBe(days)
  })
})

describe('dayByKey', () => {
  it.each<[string, boolean, string | undefined]>([
    ['ArrowLeft', false, '2024-11-12'],
    ['ArrowDown', false, '2024-11-20'],
    ['Home', false, '2024-11-11'],
    ['End', false, '2024-11-17'],
    ['PageUp', true, '2023-11-13'],
    ['Enter', false, undefined],
  ])('%s, with Shift %p, is %p', (key, shiftKey, day) => {
    expect(dayByKey('2024-11-13', { key, shiftKey }, 1)).toBe(day)
  })
})

describe('monthOf', () => {
  it('is its first day', () => {
    expect(monthOf('2024-11-12')).toBe('2024-11-01')
  })
})
