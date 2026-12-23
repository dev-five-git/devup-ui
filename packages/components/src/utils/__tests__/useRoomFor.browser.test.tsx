import { describe, expect, it } from 'bun:test'
import { act, render } from 'bun-test-env-dom'

import { replace } from '../../__tests__/replace'
import { useRoomFor } from '../useRoomFor'

function Probe() {
  return useRoomFor(656) ? 'two' : 'one'
}

describe('useRoomFor', () => {
  it('follows the width of the window', () => {
    const { container, unmount } = render(<Probe />)
    expect(container).toHaveTextContent('two')
    const restore = replace(window, 'innerWidth', 655)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(container).toHaveTextContent('one')
    unmount()
    restore()
  })
})
