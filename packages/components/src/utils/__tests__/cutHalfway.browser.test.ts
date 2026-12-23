import { describe, expect, it } from 'bun:test'

import { cutHalfway } from '../cutHalfway'

/** An element that is so many pixels from the top of the screen, and so tall */
const at = (top: number, height: number) => {
  const element = document.createElement('div')
  element.getBoundingClientRect = () => new DOMRect(0, top, 100, height)
  return element
}

describe('cutHalfway', () => {
  // The middles are 60, 100, 140 and 180px from the start
  it.each([
    ['in the middle of the last one there is room for', 190, 0, 180],
    ['there exactly', 140, 0, 140],
    ['the same way once it is scrolled', 190, 40, 180],
    ['at the end where one and a half have no room', 70, 0, 70],
  ])('cuts %s', (_, room, scrolled, cut) => {
    const scroller = at(100, 0)
    scroller.scrollTop = scrolled
    // After a head of 40px
    const items = [0, 1, 2, 3].map((index) =>
      at(140 + index * 40 - scrolled, 40),
    )
    expect(cutHalfway(scroller, items, room)).toBe(cut)
  })

  it('cuts nothing at the end of the room', () => {
    expect(cutHalfway(at(0, 0), [], 120)).toBe(120)
  })
})
