import { afterEach, describe, expect, it } from 'bun:test'

import { placeTooltip, restingPosition, visibleArea } from '../place'

const SCREEN = { top: 0, bottom: 800, left: 0, right: 390 }
const TOOLTIP = { width: 200, height: 36 }

/** A 16px icon with its top left corner at the point given */
const icon = (left: number, top: number) => ({
  left,
  top,
  right: left + 16,
  bottom: top + 16,
})

describe('restingPosition', () => {
  it.each([
    ['top', { side: 'top', align: 'center', shift: 0 }],
    ['bottom-start', { side: 'bottom', align: 'start', shift: 0 }],
    ['left-end', { side: 'left', align: 'end', shift: 0 }],
  ] as const)('reads %s', (placement, position) => {
    expect(restingPosition(placement)).toEqual(position)
  })
})

describe('placeTooltip', () => {
  it.each([
    // Room where it was asked for
    ['top', icon(187, 400), 'top', 'center', 0],
    ['bottom', icon(187, 400), 'bottom', 'center', 0],
    ['top-start', icon(100, 400), 'top', 'start', 0],
    ['top-end', icon(300, 400), 'top', 'end', 0],
    // Exactly the 8px margin left, then one pixel less
    ['top', icon(187, 54), 'top', 'center', 0],
    ['top', icon(187, 53), 'bottom', 'center', 0],
    ['bottom', icon(187, 730), 'bottom', 'center', 0],
    ['bottom', icon(187, 731), 'top', 'center', 0],
    // Moved inside from the left and the right edge
    ['top', icon(40, 400), 'top', 'center', 60],
    ['top', icon(340, 400), 'top', 'center', -66],
    ['bottom-start', icon(300, 400), 'bottom', 'start', -118],
    ['bottom-end', icon(40, 400), 'bottom', 'end', 152],
    // Beside: the opposite side, then above, then below
    ['right', icon(20, 400), 'right', 'center', 0],
    ['right', icon(300, 400), 'left', 'center', 0],
    ['left', icon(20, 400), 'right', 'center', 0],
    ['right', icon(187, 400), 'top', 'center', 0],
    ['left-start', icon(187, 400), 'top', 'center', 0],
    ['right-end', icon(187, 20), 'bottom', 'center', 0],
    // Beside, moved inside from the top and the bottom edge
    ['right', icon(20, 4), 'right', 'center', 14],
    ['right-start', icon(20, 780), 'right', 'start', -24],
  ] as const)(
    'puts a %s tooltip of %p on the %s, %s, moved by %p',
    (placement, trigger, side, align, shift) => {
      expect(placeTooltip(placement, trigger, TOOLTIP, SCREEN)).toEqual({
        side,
        align,
        shift,
      })
    },
  )

  it.each([
    ['top', 'top'],
    ['bottom', 'bottom'],
    ['left', 'top'],
    ['right', 'top'],
  ] as const)(
    'puts a %s tooltip with no room anywhere on the %s',
    (placement, side) => {
      expect(
        placeTooltip(placement, icon(100, 20), TOOLTIP, {
          top: 0,
          bottom: 60,
          left: 0,
          right: 216,
        }).side,
      ).toBe(side)
    },
  )
})

describe('placeTooltip in an area smaller than the screen', () => {
  const area = { top: 100, bottom: 700, left: 16, right: 374 }

  it.each([
    ['top', icon(40, 400), 'top', 'center', 76],
    ['top', icon(340, 400), 'top', 'center', -82],
    ['top', icon(187, 153), 'bottom', 'center', 0],
    ['bottom', icon(187, 631), 'top', 'center', 0],
    ['right', icon(141, 400), 'top', 'center', 0],
    ['left', icon(233, 400), 'top', 'center', 0],
    ['right', icon(20, 104), 'right', 'center', 14],
  ] as const)(
    'puts a %s tooltip of %p on the %s, %s, moved by %p',
    (placement, trigger, side, align, shift) => {
      expect(placeTooltip(placement, trigger, TOOLTIP, area)).toEqual({
        side,
        align,
        shift,
      })
    },
  )
})

describe('visibleArea', () => {
  afterEach(() => document.body.replaceChildren())

  /** An element in a card at 16 to 374 and 100 to 700, with the overflow given, in a 1024 by 768 screen */
  function inCard(style: string) {
    const card = document.createElement('div')
    card.style.cssText = style
    card.getBoundingClientRect = () => new DOMRect(16, 100, 358, 600)
    const element = card.appendChild(document.createElement('span'))
    document.body.append(card)
    const root = document.documentElement
    Object.defineProperty(root, 'clientWidth', {
      configurable: true,
      value: 1024,
    })
    Object.defineProperty(root, 'clientHeight', {
      configurable: true,
      value: 768,
    })
    try {
      return visibleArea(element)
    } finally {
      Reflect.deleteProperty(root, 'clientWidth')
      Reflect.deleteProperty(root, 'clientHeight')
    }
  }

  it.each([
    ['', { top: 0, bottom: 768, left: 0, right: 1024 }],
    [
      'overflow-x: hidden; overflow-y: hidden',
      { top: 100, bottom: 700, left: 16, right: 374 },
    ],
    [
      'overflow-x: auto; overflow-y: auto',
      { top: 100, bottom: 700, left: 16, right: 374 },
    ],
    ['overflow-x: clip', { top: 0, bottom: 768, left: 16, right: 374 }],
    ['overflow-y: clip', { top: 100, bottom: 700, left: 0, right: 1024 }],
  ])('of an element in a card with "%s"', (style, area) => {
    expect(inCard(style)).toEqual(area)
  })
})
