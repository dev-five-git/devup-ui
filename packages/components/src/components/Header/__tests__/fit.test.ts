import { describe, expect, it } from 'bun:test'

import { fitItems } from '../fit'

describe('fitItems', () => {
  it.each([
    ['room to spare', 900, 230, 5, { side: 50, fits: true }],
    ['just enough room', 730, 230, 5, { side: 50, fits: true }],
    ['less room', 560, 230, 5, { side: 33, fits: true }],
    ['the least room', 390, 230, 5, { side: 16, fits: true }],
    ['no room', 389, 230, 5, { side: 16, fits: false }],
    ['no items', 0, 0, 0, { side: 50, fits: true }],
  ])('has %s', (_, room, names, count, fit) => {
    expect(fitItems(room, names, count)).toEqual(fit)
  })
})
