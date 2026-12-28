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
    ['a keyboard', 460, {}, '340'],
    ['a keyboard, with the page moved up', 460, { offsetTop: 40.4 }, '300'],
    ['no keyboard', 800, {}, '0'],
    ['more than there is', 810, {}, '0'],
    ['a page that is zoomed in on', 400, { scale: 2 }, '0'],
  ])('tells of %s', (_, height, more, room) => {
    const viewport = showsOf(height, more)
    const { getByTestId, unmount } = render(<Sheet />)
    act(() => void viewport.dispatchEvent(new Event('resize')))
    const sheet = getByTestId('sheet')
    expect(sheet.style.getPropertyValue('--keyboard')).toBe(room)
    unmount()
    viewport.dispatchEvent(new Event('resize'))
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
