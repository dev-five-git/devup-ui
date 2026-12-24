import { describe, expect, it } from 'bun:test'
import type { ChangeEvent } from 'react'

import { digitsOf } from '../../components/DatePicker/typed'
import { typeInto } from '../typeInto'

const month = (before: string, value: string, native: object) =>
  typeInto(
    { nativeEvent: native, target: { value } } as ChangeEvent<HTMLInputElement>,
    before,
    2,
    (text) => digitsOf('month', text),
  )
const key = (data: string) => ({ data, inputType: 'insertText' })
const erased = { data: null, inputType: 'deleteContentBackward' }

describe('typeInto', () => {
  it.each<[string, string, string, object, string, boolean]>([
    ['a digit another one can follow', '', '1', key('1'), '1', false],
    ['the last digit', '1', '12', key('2'), '12', true],
    ['a digit no other can follow', '', '2', key('2'), '02', true],
    ['one over a part that is full', '11', '2', key('2'), '02', true],
    ['one over the same number', '02', '2', key('2'), '02', true],
    ['one there is no room for', '11', '112', key('2'), '02', true],
    ['one that starts a full part over', '11', '111', key('1'), '1', false],
    ['a letter', '11', '11a', key('a'), '11', false],
    ['what a key erases', '12', '1', erased, '1', false],
    ['a zero that a key erases', '02', '2', erased, '02', false],
    [
      'digits that are pasted',
      '11',
      '05',
      { data: null, inputType: 'insertFromPaste' },
      '05',
      true,
    ],
    ['what a browser fills in', '', '05', {}, '05', true],
    ['too much that it fills in', '11', '123', {}, '12', true],
  ])('takes %s: "%s" to "%s"', (_, before, value, native, text, next) => {
    expect(month(before, value, native)).toEqual({ text, next })
  })
})
