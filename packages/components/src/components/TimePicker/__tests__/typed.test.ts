import { describe, expect, it } from 'bun:test'

import { readTime, writeTime } from '../times'
import {
  type Clock,
  digitsOf,
  halved,
  isBlank,
  isWhole,
  pastedTime,
  type Period,
  type Segment,
  settled,
  stepped,
  timeOf,
  typedOf,
} from '../typed'

const half: Clock = { hour12: true, seconds: false }
const whole: Clock = { hour12: false, seconds: true }
const typed = (
  hour: string,
  minute = '',
  second = '',
  period: Period | '' = '',
) => ({ period, hour, minute, second })

describe('typedOf', () => {
  it.each<[string, Clock, ReturnType<typeof typed>]>([
    ['15:43:11', half, typed('03', '43', '', 'pm')],
    ['00:05:00', half, typed('12', '05', '', 'am')],
    ['12:05:00', half, typed('12', '05', '', 'pm')],
    ['15:43:11', whole, typed('15', '43', '11', 'pm')],
    ['', half, typed('')],
  ])('writes "%s" as %p', (time, clock, parts) => {
    expect(typedOf(readTime(time), clock)).toEqual(parts)
  })
})

describe('digitsOf', () => {
  it.each<[Segment, string, string]>([
    ['hour', '1', '1'],
    ['hour', '2', '2'],
    ['hour', '3', '03'],
    ['minute', '5', '5'],
    ['minute', '6', '06'],
    ['second', '123', '12'],
    ['second', 'a4', '4'],
    ['hour', '', ''],
  ])('%s "%s" is "%s"', (segment, text, digits) => {
    expect(digitsOf(segment, text)).toBe(digits)
  })
})

describe('halved', () => {
  it.each<[string, Period | '', Clock, string, Period | '']>([
    ['15', '', half, '03', 'pm'],
    ['23', 'am', half, '11', 'pm'],
    ['00', 'pm', half, '12', 'am'],
    ['12', '', half, '12', 'pm'],
    ['12', 'am', half, '12', 'am'],
    ['11', 'pm', half, '11', 'pm'],
    ['11', '', half, '11', 'am'],
    ['1', '', half, '1', ''],
    ['25', '', half, '25', 'am'],
    ['15', '', whole, '15', 'am'],
    ['', 'pm', half, '', 'pm'],
  ])('reads %s "%s"', (hour, period, clock, nextHour, nextPeriod) => {
    expect(halved(typed(hour, '', '', period), clock)).toEqual(
      typed(nextHour, '', '', nextPeriod),
    )
  })
})

describe('settled', () => {
  it.each<
    [string, ReturnType<typeof typed>, Clock, boolean, ReturnType<typeof typed>]
  >([
    ['a digit', typed('3'), half, false, typed('03')],
    ['an hour alone', typed('3'), half, true, typed('03', '00')],
    ['one with seconds', typed('3'), whole, true, typed('03', '00', '00')],
    ['a minute alone', typed('', '5'), half, true, typed('', '05')],
    ['nothing', typed(''), half, true, typed('')],
  ])('fills up %s', (_, parts, clock, outside, next) => {
    expect(settled(parts, clock, outside)).toEqual(next)
  })
})

describe('isWhole and isBlank', () => {
  it.each<[ReturnType<typeof typed>, Clock, boolean, boolean]>([
    [typed('03', '43'), half, true, false],
    [typed('03', '43'), whole, false, false],
    [typed('03', '4'), half, false, false],
    [typed('', '', '', 'pm'), half, false, true],
  ])('of %p', (parts, clock, all, none) => {
    expect(isWhole(parts, clock)).toBe(all)
    expect(isBlank(parts)).toBe(none)
  })
})

describe('timeOf', () => {
  it.each<[ReturnType<typeof typed>, Clock, string | undefined]>([
    [typed('03', '43', '', 'pm'), half, '15:43:00'],
    [typed('12', '00', '', 'am'), half, '00:00:00'],
    [typed('12', '00', '', 'pm'), half, '12:00:00'],
    [typed('15', '43', '11'), whole, '15:43:11'],
    [typed('25', '00', '', 'am'), half, undefined],
    [typed('24', '00', '00'), whole, undefined],
    [typed('10', '60', '00'), whole, undefined],
    [typed('10', '00', '60'), whole, undefined],
  ])('of %p', (parts, clock, expected) => {
    const time = timeOf(parts, clock)
    expect(time === undefined ? undefined : writeTime(time, true)).toBe(
      expected,
    )
  })
})

describe('pastedTime', () => {
  const words = { am: '오전', pm: '오후' }
  it.each<[string, string | undefined]>([
    ['15:43', '15:43:00'],
    ['15:43:11', '15:43:11'],
    ['3:43 PM', '15:43:00'],
    ['12:05 a.m.', '00:05:00'],
    ['오후 3시 43분', '15:43:00'],
    ['오전 9시 7분 5초', '09:07:05'],
    ['99:99', undefined],
    ['noon', undefined],
  ])('takes "%s"', (text, expected) => {
    const parts = pastedTime(text, whole, words)
    expect(parts && writeTime(timeOf(parts, whole)!, true)).toBe(expected)
  })
})

describe('stepped', () => {
  it.each<[Segment, string, 1 | -1, Clock, number, string]>([
    ['hour', '12', 1, half, 1, '01'],
    ['hour', '01', -1, half, 1, '12'],
    ['hour', '23', 1, whole, 1, '00'],
    ['hour', '00', -1, whole, 1, '23'],
    ['minute', '59', 1, half, 1, '00'],
    ['minute', '30', 1, half, 10, '40'],
    ['minute', '35', 1, half, 10, '40'],
    ['minute', '35', -1, half, 10, '30'],
    ['minute', '50', 1, half, 10, '00'],
    ['minute', '00', -1, half, 25, '50'],
    ['second', '00', -1, whole, 10, '59'],
    ['minute', '', 1, half, 1, '09'],
  ])('%s %s by %d', (segment, text, by, clock, step, next) => {
    expect(stepped(segment, text, by, '09', clock, step)).toBe(next)
  })
})
