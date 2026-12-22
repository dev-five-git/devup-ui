import { describe, expect, it } from 'bun:test'

import { fitLinks } from '../fit'

const links = (count: number, width = 100) =>
  Array.from({ length: count }, () => width)

describe('fitLinks', () => {
  it.each([
    [
      'few with room to spare',
      1200,
      links(5),
      { gap: 20, alike: false, fits: true },
    ],
    [
      'few that move closer',
      630,
      links(5),
      { gap: 7, alike: false, fits: true },
    ],
    [
      'few with no room between them',
      600,
      links(5),
      { gap: 0, alike: false, fits: true },
    ],
    ['few without room', 599, links(5), { gap: 0, alike: false, fits: false }],
    [
      'few with a long name',
      1200,
      [600, 60],
      { gap: 20, alike: false, fits: true },
    ],
    ['one', 120, links(1), { gap: 0, alike: false, fits: true }],
    [
      'many, which share the row',
      1200,
      links(10),
      { gap: 0, alike: true, fits: true },
    ],
    [
      'many with a long name',
      1200,
      [...links(9), 250],
      { gap: 0, alike: false, fits: true },
    ],
    [
      'many without room',
      999,
      links(10),
      { gap: 0, alike: false, fits: false },
    ],
  ])('has %s', (_, room, widths, fit) => {
    expect(fitLinks(room, widths)).toEqual(fit)
  })
})
