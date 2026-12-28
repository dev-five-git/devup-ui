import { afterEach, describe, expect, it, mock } from 'bun:test'
import { act, render } from 'bun-test-env-dom'
import { useRef } from 'react'

import { useKeyboardRoom } from '../useKeyboardRoom'

const own = Object.getOwnPropertyDescriptor(window, 'visualViewport')
/** A screen of 800px, of which so much is to be seen */
const showsOf = (height: number, more: object = {}) => {
  const viewport = Object.assign(new EventTarget(), {
    height,
    offsetTop: 0,
    scale: 1,
    ...more,
  })
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: viewport,
  })
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: 800,
  })
  return viewport
}
const Sheet = () => {
  const ref = useRef<HTMLDivElement>(null)
  useKeyboardRoom(ref)
  return (
    <>
      <div ref={ref} data-testid="sheet">
        <input aria-label="Inside" />
      </div>
      <input aria-label="Outside" />
    </>
  )
}

describe('useKeyboardRoom', () => {
  afterEach(() => {
    Reflect.deleteProperty(document.documentElement, 'clientHeight')
    if (own) Object.defineProperty(window, 'visualViewport', own)
    else Reflect.deleteProperty(window, 'visualViewport')
  })

  it.each([
    ['a keyboard', 460, {}, ['340', '0']],
    ['a page moved up', 460, { offsetTop: 40.4 }, ['300', '40']],
    ['one moved up by more', 460, { offsetTop: 400 }, ['0', '400']],
    ['one pulled down', 460, { offsetTop: -20 }, ['360', '0']],
    ['no keyboard', 800, {}, ['0', '0']],
    ['more than there is', 810, { offsetTop: 10 }, ['0', '0']],
    ['one zoomed in on', 400, { offsetTop: 40, scale: 2 }, ['0', '0']],
  ])('tells of %s', (_, height, more, room) => {
    const viewport = showsOf(height, more)
    const { getByTestId, unmount } = render(<Sheet />)
    const { style } = getByTestId('sheet')
    for (const type of ['resize', 'scroll']) {
      style.cssText = ''
      act(() => void viewport.dispatchEvent(new Event(type)))
      expect(
        ['--keyboard', '--keyboardTop'].map((name) =>
          style.getPropertyValue(name),
        ),
      ).toEqual(room)
    }
    unmount()
    viewport.dispatchEvent(new Event('resize'))
    viewport.dispatchEvent(new Event('scroll'))
  })

  it.each([
    ['Inside', 460, 1],
    ['Inside', 800, 0],
    ['Outside', 460, 0],
  ])('scrolls to what is typed in: %s with %p', (name, height, times) => {
    const viewport = showsOf(height)
    const { getByRole } = render(<Sheet />)
    const input = getByRole('textbox', { name })
    const scrollIntoView = mock()
    input.scrollIntoView = scrollIntoView
    input.focus()
    act(() => void viewport.dispatchEvent(new Event('resize')))
    // Not again as the page moves, which that does as well
    act(() => void viewport.dispatchEvent(new Event('scroll')))
    expect(scrollIntoView).toHaveBeenCalledTimes(times)
  })

  it('does without where a browser does not tell', () => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: undefined,
    })
    const { getByTestId } = render(<Sheet />)
    expect(getByTestId('sheet').style.getPropertyValue('--keyboard')).toBe('')
  })
})
