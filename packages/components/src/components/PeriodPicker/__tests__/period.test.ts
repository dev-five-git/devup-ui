import { describe, expect, it } from 'bun:test'

import {
  anchorOf,
  between,
  includes,
  isSame,
  lengthOf,
  NOTHING,
  type Period,
  picked,
  type Side,
  withSide,
} from '../period'

const period = (start: string, end = ''): Period => ({
  end: end && `2024-${end}`,
  start: start && `2024-${start}`,
})

describe('anchorOf', () => {
  it.each([
    [period('10-30'), '2024-10-30'],
    [period('', '11-12'), '2024-11-12'],
    [period('10-30', '11-12'), ''],
    [NOTHING, ''],
  ])('of %p is "%s"', (of, day) => {
    expect(anchorOf(of)).toBe(day)
  })
})

describe('picked', () => {
  it.each<[string, Period, string, Period]>([
    ['a start', NOTHING, '10-30', period('10-30')],
    ['an end', period('10-30'), '11-12', period('10-30', '11-12')],
    ['an earlier day', period('10-30'), '10-20', period('10-20', '10-30')],
    ['the same day', period('10-30'), '10-30', period('10-30', '10-30')],
    ['a new start', period('10-30', '11-12'), '11-01', period('11-01')],
  ])('takes %s', (_, of, day, next) => {
    expect(picked(of, `2024-${day}`)).toEqual(next)
  })
})

describe('withSide', () => {
  it.each<[string, Period, Side, string, Period]>([
    ['an end', period('10-30'), 'end', '11-05', period('10-30', '11-05')],
    ['a start', NOTHING, 'start', '10-30', period('10-30')],
    [
      'a start before the end',
      period('10-30', '11-05'),
      'start',
      '11-01',
      period('11-01', '11-05'),
    ],
    [
      'a start after it',
      period('10-30', '11-05'),
      'start',
      '11-06',
      period('11-06'),
    ],
    [
      'a start too long before it',
      period('10-30', '11-05'),
      'start',
      '10-20',
      period('10-20'),
    ],
  ])('takes %s', (_, of, side, day, next) => {
    expect(withSide(of, side, `2024-${day}`, 14)).toEqual(next)
  })
})

describe('a period', () => {
  it.each([
    ['11-01', '11-01', 1],
    ['10-30', '11-12', 14],
    ['01-01', '12-31', 366],
  ])('from %s to %s has %d days', (start, end, days) => {
    expect(lengthOf(period(start, end))).toBe(days)
  })

  it.each([
    [period('10-30', '11-12'), '11-01', true],
    [period('10-30', '11-12'), '10-30', true],
    [period('10-30', '11-12'), '11-13', false],
    [period('10-30'), '10-30', false],
    [period('', '11-12'), '11-12', false],
  ])('%p has %s: %p', (of, day, has) => {
    expect(includes(of, `2024-${day}`)).toBe(has)
  })

  it('is between two days, and the same as one with the same days', () => {
    expect(between('2024-11-12', '2024-10-30')).toEqual(
      period('10-30', '11-12'),
    )
    expect(isSame(period('10-30'), period('10-30'))).toBe(true)
    expect(isSame(period('10-30'), period('10-30', '11-12'))).toBe(false)
  })
})
