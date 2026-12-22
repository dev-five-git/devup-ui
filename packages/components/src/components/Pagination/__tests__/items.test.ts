import { describe, expect, it } from 'bun:test'

import { itemsOn, pageAfterResize, pagesFor } from '../items'

describe('items on pages', () => {
  it.each([
    [315, 10, 32],
    [320, 10, 32],
    [321, 10, 33],
    [1, 10, 1],
    [0, 10, 1],
  ])('takes %p items, %p to a page, %p pages', (items, size, pages) => {
    expect(pagesFor(items, size)).toBe(pages)
  })

  it.each([
    [1, 10, 315, [1, 10]],
    [4, 10, 315, [31, 40]],
    [32, 10, 315, [311, 315]],
    [1, 10, 3, [1, 3]],
    [1, 10, 0, [0, 0]],
  ])('has on page %p, %p to a page, of %p the items %p', (...args) => {
    const [page, size, items, expected] = args
    expect(itemsOn(page, size, items)).toEqual(expected as [number, number])
  })

  it.each([
    [4, 10, 20, 2],
    [2, 20, 10, 3],
    [32, 10, 100, 4],
    [1, 10, 100, 1],
    [3, 50, 20, 6],
  ])('goes from page %p, %p to a page, with %p to %p', (...args) => {
    const [page, size, next, expected] = args
    expect(pageAfterResize(page, size, next)).toBe(expected)
  })
})
