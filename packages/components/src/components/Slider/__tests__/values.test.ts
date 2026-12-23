import { describe, expect, it } from 'bun:test'

import { longest, snap, typedNumber } from '../values'

describe('snap', () => {
  it.each([
    [315, 1, 1000, 1, 315],
    [0, 1, 1000, 1, 1],
    [5000, 1, 1000, 1, 1000],
    [12, 0, 100, 5, 10],
    [13, 0, 100, 5, 15],
    // No step ends at 10
    [10, 0, 10, 3, 9],
    [0.30000000000000004, 0, 1, 0.1, 0.3],
    [0.26, 0.05, 1, 0.1, 0.25],
    [0.0000014, 0, 1, 1e-6, 0.000001],
    [-7, -10, 10, 5, -5],
    [5, 10, 10, 1, 10],
    [5, 10, 0, 1, 10],
  ])('puts %p between %p and %p by %p at %p', (...args) => {
    const [value, min, max, step, expected] = args
    expect(snap(value, min, max, step)).toBe(expected)
  })
})

describe('longest', () => {
  it.each([
    [1, 1000, 1, 4],
    [-1000, 0, 1, 5],
    [0, 1, 0.1, 3],
    [0, 100, 0.25, 6],
    [0.5, 9, 1, 3],
  ])('is of a value between %p and %p by %p', (min, max, step, digits) => {
    expect(longest(min, max, step)).toBe(digits)
  })
})

describe('typedNumber', () => {
  it.each([
    ['315', 315],
    [' 1,000 ', 1000],
    ['-0.5', -0.5],
    ['', Number.NaN],
    ['  ', Number.NaN],
    ['ten', Number.NaN],
    ['1 2', Number.NaN],
  ])('reads %p as %p', (text, expected) => {
    expect(typedNumber(text)).toBe(expected)
  })
})
