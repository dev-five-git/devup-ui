import { describe, expect, it } from 'bun:test'

import {
  dayNear,
  dayOf,
  digitsOf,
  isBlank,
  isWhole,
  pastedDate,
  type Segment,
  settled,
  stepped,
  typedOf,
} from '../typed'

const typed = (year: string, month: string, day: string) => ({
  year,
  month,
  day,
})

describe('typedOf', () => {
  it.each([
    ['2024-11-21', typed('2024', '11', '21')],
    ['2024-02-30', typed('', '', '')],
    ['', typed('', '', '')],
  ])('writes "%s"', (value, parts) => {
    expect(typedOf(value)).toEqual(parts)
  })
})

describe('digitsOf', () => {
  it.each<[Segment, string, string]>([
    ['year', '2', '2'],
    ['year', '20245', '2024'],
    ['month', '1', '1'],
    ['month', '2', '02'],
    ['month', '0', '0'],
    ['month', '1a2', '12'],
    ['day', '3', '3'],
    ['day', '4', '04'],
    ['day', 'x', ''],
  ])('holds as %s, of "%s": "%s"', (segment, text, digits) => {
    expect(digitsOf(segment, text)).toBe(digits)
  })
})

describe('settled', () => {
  it.each<[Segment, string, string, number | undefined]>([
    ['month', '1', '01', undefined],
    ['day', '3', '03', undefined],
    ['day', '', '', undefined],
    ['year', '26', '2026', undefined],
    ['year', '26', '2026', 2026],
    ['year', '27', '1927', 2026],
    ['year', '99', '1999', 2026],
    ['year', '99', '2099', 2100],
    ['year', '202', '0202', 2026],
    ['year', '2026', '2026', 2024],
  ])('leaves %s with "%s" as "%s", up to %p', (segment, text, left, last) => {
    expect(settled(segment, text, last)).toBe(left)
  })
})

describe('what is written', () => {
  it.each([
    [typed('2024', '11', '21'), true, false, '2024-11-21'],
    [typed('2024', '02', '31'), true, false, undefined],
    [typed('2024', '1', '21'), false, false, undefined],
    [typed('2024', '', ''), false, false, undefined],
    [typed('', '', ''), false, true, undefined],
  ])('%p', (parts, whole, blank, day) => {
    expect(isWhole(parts)).toBe(whole)
    expect(isBlank(parts)).toBe(blank)
    expect(dayOf(parts)).toBe(day)
  })
})

describe('dayNear', () => {
  it.each([
    ['nothing', typed('', '', ''), '2024-11-21'],
    ['a part of a year', typed('201', '', ''), '2024-11-21'],
    ['a year', typed('2013', '', ''), '2013-11-21'],
    ['no year', typed('0000', '', ''), '2024-11-21'],
    ['a month', typed('', '02', ''), '2024-02-21'],
    ['no such month', typed('2013', '13', ''), '2013-11-21'],
    ['a day', typed('', '', '05'), '2024-11-05'],
    ['a whole date', typed('2013', '02', '22'), '2013-02-22'],
    ['no such day', typed('2013', '02', '31'), '2013-02-28'],
  ])('shows for %s', (_, parts, day) => {
    expect(dayNear(parts, '2024-11-21')).toBe(day)
  })
})

describe('pastedDate', () => {
  it.each([
    ['2024-11-21', typed('2024', '11', '21')],
    [' 2026. 1. 5. ', typed('2026', '01', '05')],
    ['2026년 1월 5일', typed('2026', '01', '05')],
    ['20260105', typed('2026', '01', '05')],
    ['2026-02-31', typed('2026', '02', '31')],
    ['21', undefined],
    ['1/5/2026', undefined],
  ])('reads "%s"', (text, parts) => {
    expect(pastedDate(text)).toEqual(parts)
  })
})

describe('stepped', () => {
  it.each<[Segment, string, 1 | -1, string]>([
    ['year', '2024', 1, '2025'],
    ['year', '9999', 1, '0001'],
    ['month', '12', 1, '01'],
    ['month', '01', -1, '12'],
    ['day', '3', 1, '04'],
    ['day', '31', 1, '01'],
    ['day', '', -1, '22'],
  ])('moves %s from "%s" by %d to "%s"', (segment, text, by, next) => {
    expect(stepped(segment, text, by, '22')).toBe(next)
  })
})
