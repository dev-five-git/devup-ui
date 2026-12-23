import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render, screen } from 'bun-test-env-dom'
import { useRef } from 'react'

import { replace } from '../../__tests__/replace'
import { usePopupPlace } from '../usePopupPlace'

const onLost = mock()

function Field({ atEnd }: { atEnd?: boolean }) {
  const fieldRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const place = usePopupPlace({
    atEnd,
    fieldRef,
    gap: 4,
    maxHeight: 300,
    onLost,
    open: true,
    popupRef,
  })
  return (
    <section style={{ overflowX: 'hidden' }}>
      <div ref={fieldRef} />
      <div
        ref={popupRef}
        data-above={place.field?.left}
        data-shift={place.shift}
        data-testid="popup"
      />
    </section>
  )
}

describe('usePopupPlace', () => {
  const root = document.documentElement
  const stubs: [object, string, () => unknown][] = [
    [root, 'clientWidth', () => 390],
    [root, 'clientHeight', () => 800],
    [HTMLElement.prototype, 'offsetWidth', () => width],
    [HTMLElement.prototype, 'showPopover', () => showPopover],
  ]
  const showPopover = mock()
  let own: (PropertyDescriptor | undefined)[] = []
  let width = 0
  let field = new DOMRect()
  let card = new DOMRect()

  beforeEach(() => {
    own = stubs.map(([target, name]) =>
      Object.getOwnPropertyDescriptor(target, name),
    )
    for (const [target, name, get] of stubs)
      Object.defineProperty(target, name, { configurable: true, get })
    spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        return this.tagName === 'SECTION' ? card : field
      },
    )
    showPopover.mockClear()
    onLost.mockClear()
  })
  afterEach(() => {
    mock.restore()
    stubs.forEach(([target, name], index) => {
      const before = own[index]
      if (before) Object.defineProperty(target, name, before)
      else Reflect.deleteProperty(target, name)
    })
  })

  // Each is its left and its width
  it.each<[string, boolean, number[], number[], number, boolean, number]>([
    ['fits in its card', false, [16, 358], [41, 308], 300, false, 0],
    ['is past the end of its card', false, [16, 358], [41, 308], 340, true, 0],
    [
      'is as wide as its card, rounded',
      false,
      [16, 357.6],
      [16, 357.6],
      358,
      false,
      0,
    ],
    ['stays on the screen', false, [0, 390], [100, 200], 340, false, 58],
    [
      'moves past the start of its card',
      false,
      [90, 300],
      [100, 200],
      340,
      true,
      58,
    ],
    ['ends with its field', true, [16, 358], [300, 60], 200, false, 0],
    [
      'ends with its field, past the start of its card',
      true,
      [200, 174],
      [300, 60],
      200,
      true,
      0,
    ],
  ])(
    '%s',
    (_, atEnd, [cardLeft, cardWidth], [left, own], wide, above, shift) => {
      card = new DOMRect(cardLeft, 0, cardWidth, 800)
      field = new DOMRect(left, 100, own, 50)
      width = wide
      render(<Field atEnd={atEnd} />)
      const popup = screen.getByTestId('popup')
      expect(showPopover).toHaveBeenCalledTimes(above ? 1 : 0)
      expect(popup.getAttribute('popover')).toBe(above ? 'manual' : null)
      expect(popup).toHaveAttribute('data-shift', String(shift))
      expect(onLost).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['start', -400],
    ['end', 400],
  ])('is lost once its field is past the %s of its card', (_, left) => {
    card = new DOMRect(16, 0, 358, 800)
    field = new DOMRect(41, 100, 308, 50)
    width = 340
    render(<Field />)
    expect(onLost).not.toHaveBeenCalled()
    field = new DOMRect(left, 100, 308, 50)
    fireEvent.scroll(document)
    expect(onLost).toHaveBeenCalledTimes(1)
  })

  it('is measured again as it gets another width', () => {
    let resized = () => {}
    const disconnect = mock()
    const restore = replace(
      globalThis,
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback
        }
        disconnect = disconnect
        observe = () => {}
        unobserve = () => {}
      } as unknown as typeof ResizeObserver,
    )
    card = new DOMRect(16, 0, 358, 800)
    field = new DOMRect(41, 100, 308, 50)
    width = 360
    const { unmount } = render(<Field />)
    const shift = () => screen.getByTestId('popup').dataset.shift
    expect(shift()).toBe('19')
    width = 300
    act(() => resized())
    expect(shift()).toBe('0')
    // It fits in its card now, but is above it already
    expect(screen.getByTestId('popup').dataset.above).toBe('41')
    unmount()
    expect(disconnect).toHaveBeenCalled()
    restore()
  })
})
