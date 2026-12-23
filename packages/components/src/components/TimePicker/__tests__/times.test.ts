import { describe, expect, it } from 'bun:test'

import {
  LAST,
  type Limits,
  nearest,
  readTime,
  refusal,
  timeNow,
  writeTime,
} from '../times'

const at = (text: string) => readTime(text)!
const limits = (min = '00:00', max = '23:59:59', step = 1): Limits => ({
  max: at(max),
  min: at(min),
  step,
})

describe('readTime', () => {
  it.each<[string | undefined, number | undefined]>([
    ['00:00', 0],
    ['15:43', 56580],
    ['15:43:11', 56591],
    ['23:59:59', LAST],
    ['24:00', undefined],
    ['12:60', undefined],
    ['3:43', undefined],
    ['', undefined],
    [undefined, undefined],
  ])('reads %p as %p', (text, time) => {
    expect(readTime(text)).toBe(time)
  })
})

describe('writeTime', () => {
  it.each([
    ['09:05:07', true, '09:05:07'],
    ['09:05:07', false, '09:05'],
  ])('writes %s, seconds %p', (text, seconds, written) => {
    expect(writeTime(at(text), seconds)).toBe(written)
  })
})

describe('refusal', () => {
  it.each([
    ['09:00', undefined],
    ['18:00', undefined],
    ['08:59', 'range'],
    ['18:10', 'range'],
    ['09:05', 'step'],
  ])('of %s is %p', (text, reason) => {
    expect(refusal(at(text), limits('09:00', '18:00', 10))).toBe(reason)
  })
})

describe('nearest', () => {
  it.each([
    ['a time there is', '10:30', limits('09:00', '18:00', 10), '10:30'],
    ['before the first one', '08:00', limits('09:00', '18:00', 10), '09:00'],
    ['after the last one', '23:55', limits('09:00', '18:00', 10), '18:00'],
    ['between two', '10:34', limits('00:00', '23:59', 10), '10:30'],
    ['in the middle of two', '10:35', limits('00:00', '23:59', 10), '10:40'],
    ['at the end of a day', '23:58', limits('00:00', '23:59', 10), '23:50'],
    [
      'where the first one is between two',
      '08:00',
      limits('09:05', '18:00', 30),
      '09:30',
    ],
    ['where there is none', '08:00', limits('09:05', '09:10', 30), '09:05'],
  ])('%s', (_, text, of, expected) => {
    expect(writeTime(nearest(at(text), of), false)).toBe(expected)
  })
})

describe('timeNow', () => {
  it.each([
    [1, '14:58:00'],
    [10, '15:00:00'],
  ])('is to the minute, in steps of %d', (step, expected) => {
    const now = new Date(2024, 10, 9, 14, 58, 41)
    expect(
      writeTime(timeNow(limits('00:00', '23:59:59', step), now), true),
    ).toBe(expected)
  })
})
