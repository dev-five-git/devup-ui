import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'

import { readTime } from '../times'
import { sayTime, wordsOf } from '../words'

const units = { hourUnit: '시', minuteUnit: '분', secondUnit: '초' }

afterEach(() => mock.restore())

describe('wordsOf', () => {
  it.each([
    ['en', 'AM', 'PM', false],
    ['ko', '오전', '오후', true],
  ])('in %s', (locale, am, pm, periodFirst) => {
    expect(wordsOf(locale)).toEqual({ am, periodFirst, pm })
  })

  it('has words where a browser has none', () => {
    spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([
      { type: 'hour', value: '9' },
    ])
    expect(wordsOf('en')).toEqual({ am: 'AM', periodFirst: false, pm: 'PM' })
  })
})

describe('sayTime', () => {
  it.each([
    ['15:43:11', 'en', true, false, undefined, '3:43 PM'],
    ['15:43:11', 'en', true, true, undefined, '3:43:11 PM'],
    ['00:05', 'ko', true, false, undefined, '오전 12:05'],
    ['09:05', 'en', false, false, undefined, '09:05'],
    ['15:43', 'ko', true, false, units, '오후 3시 43분'],
    ['15:43:11', 'ko', false, true, units, '15시 43분 11초'],
  ])(
    '%s in %s, hour12 %p, seconds %p',
    (time, locale, hour12, seconds, of, text) => {
      expect(
        sayTime(readTime(time)!, { hour12, seconds }, wordsOf(locale), of),
      ).toBe(text)
    },
  )
})
