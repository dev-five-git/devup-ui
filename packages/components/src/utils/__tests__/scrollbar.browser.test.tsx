import { afterEach, describe, expect, it } from 'bun:test'
import { act, render } from 'bun-test-env-dom'

import { replace } from '../../__tests__/replace'
import { useScrollbar } from '../scrollbar'

function Probe() {
  const ref = useScrollbar()
  return (
    <div ref={ref} style={{ border: '1px solid red' }}>
      Text
    </div>
  )
}

const restores: (() => void)[] = []
/** Gives what is 100px wide with a line of 1px around it so much room inside */
const roomOf = (width: number) => {
  restores.push(
    replace(HTMLElement.prototype, 'offsetWidth', 100),
    replace(HTMLElement.prototype, 'clientWidth', width),
  )
}
afterEach(() => {
  // The last one first, as each brings back what was there before it
  for (const restore of restores.splice(0).reverse()) restore()
})

const scrollbarIn = (container: Element) =>
  (container.firstElementChild as HTMLElement).style.getPropertyValue(
    '--scrollbar',
  )

describe('useScrollbar', () => {
  it.each([
    ['how wide the scrollbar is, without the line around it', 94, '4'],
    ['nothing of a scrollbar that takes no room', 98, ''],
  ])('tells %s', (_, room, told) => {
    roomOf(room)
    expect(scrollbarIn(render(<Probe />).container)).toBe(told)
  })

  it('follows a scrollbar that comes and goes', () => {
    const watching = new Map<object, () => void>()
    restores.push(
      replace(
        globalThis,
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            watching.set(this, callback)
          }
          observe() {}
          disconnect() {
            watching.delete(this)
          }
        } as unknown as typeof ResizeObserver,
      ),
    )
    const changed = () => {
      for (const callback of watching.values()) callback()
    }
    roomOf(98)
    const { container, unmount } = render(<Probe />)
    expect(watching.size).toBe(1)

    roomOf(94)
    act(changed)
    expect(scrollbarIn(container)).toBe('4')

    roomOf(98)
    act(changed)
    expect(scrollbarIn(container)).toBe('')

    unmount()
    expect(watching.size).toBe(0)
  })

  it('works without a ResizeObserver', () => {
    restores.push(
      replace(
        globalThis,
        'ResizeObserver',
        undefined as unknown as typeof ResizeObserver,
      ),
    )
    roomOf(94)
    expect(scrollbarIn(render(<Probe />).container)).toBe('4')
  })
})
