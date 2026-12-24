import { describe, expect, it } from 'bun:test'

import { clampPage, pagesAround, pagesWithEnds } from '../pages'

describe('pagesAround', () => {
  it.each([
    [7, 30, 5, [5, 6, 7, 8, 9]],
    [1, 30, 5, [1, 2, 3, 4, 5]],
    [2, 30, 5, [1, 2, 3, 4, 5]],
    [3, 30, 5, [1, 2, 3, 4, 5]],
    [4, 30, 5, [2, 3, 4, 5, 6]],
    [28, 30, 5, [26, 27, 28, 29, 30]],
    [30, 30, 5, [26, 27, 28, 29, 30]],
    [3, 5, 5, [1, 2, 3, 4, 5]],
    [2, 3, 5, [1, 2, 3]],
    [1, 1, 5, [1]],
    [1, 30, 3, [1, 2, 3]],
    [7, 30, 3, [6, 7, 8]],
    [30, 30, 3, [28, 29, 30]],
    [2, 2, 3, [1, 2]],
  ])('shows page %p of %p among %p as %p', (page, total, count, pages) => {
    expect(pagesAround(page, total, count)).toEqual(pages)
  })

  it.each(Array.from({ length: 9 }, (_, index) => index + 1))(
    'keeps the fewer numbers among the others on page %p',
    (page) => {
      expect(pagesAround(page, 9, 5)).toEqual(
        expect.arrayContaining(pagesAround(page, 9, 3)),
      )
    },
  )
})

describe('clampPage', () => {
  it.each([
    [0, 5, 1],
    [-3, 5, 1],
    [9, 5, 5],
    [2.7, 5, 2],
    [Number.NaN, 5, 1],
    [Number.POSITIVE_INFINITY, 5, 5],
  ])('takes page %p of %p as %p', (page, total, clamped) => {
    expect(clampPage(page, total)).toBe(clamped)
  })
})

describe('pagesWithEnds', () => {
  it.each([
    [1, 1, '1'],
    [3, 5, '1 2 3 4 5'],
    [6, 6, '1 2 3 4 5 6'],
    [1, 7, '1 2 3 4 5 after 7'],
    [4, 7, '1 2 3 4 5 after 7'],
    [5, 7, '1 before 3 4 5 6 7'],
    [4, 20, '1 2 3 4 5 after 20'],
    [5, 20, '1 before 4 5 6 after 20'],
    [16, 20, '1 before 15 16 17 after 20'],
    [17, 20, '1 before 16 17 18 19 20'],
    [20, 20, '1 before 16 17 18 19 20'],
  ])('shows page %p of %p as %p', (page, total, shown) => {
    expect(pagesWithEnds(page, total).join(' ')).toBe(shown)
  })
})
