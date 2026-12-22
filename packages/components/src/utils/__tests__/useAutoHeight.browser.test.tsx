import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, screen } from 'bun-test-env-dom'

import { Textarea } from '../../components/Textarea'

describe('useAutoHeight', () => {
  const names = ['scrollHeight', 'offsetHeight', 'clientHeight', 'offsetWidth']
  const observe = mock()
  const disconnect = mock()
  let own: (PropertyDescriptor | undefined)[] = []
  let css: PropertyDescriptor | undefined
  let observer: typeof ResizeObserver
  let sizes: Record<string, number> = {}
  let resize = () => {}
  const field = () => screen.getByRole('textbox')

  beforeEach(() => {
    sizes = {
      clientHeight: 98,
      offsetHeight: 100,
      offsetWidth: 300,
      scrollHeight: 240,
    }
    own = names.map((name) =>
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
    )
    for (const name of names)
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        get: () => sizes[name],
      })
    css = Object.getOwnPropertyDescriptor(globalThis, 'CSS')
    observer = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe = observe
      disconnect = disconnect
    } as unknown as typeof ResizeObserver
    observe.mockClear()
    disconnect.mockClear()
  })
  afterEach(() => {
    names.forEach((name, index) => {
      const before = own[index]
      if (before) Object.defineProperty(HTMLElement.prototype, name, before)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    })
    if (css) Object.defineProperty(globalThis, 'CSS', css)
    else Reflect.deleteProperty(globalThis, 'CSS')
    globalThis.ResizeObserver = observer
  })
  const setCss = (value: unknown) =>
    Object.defineProperty(globalThis, 'CSS', {
      configurable: true,
      value,
      writable: true,
    })
  const setSupport = (supported?: boolean) =>
    setCss(supported === undefined ? undefined : { supports: () => supported })

  it.each([
    ['is left to the browser that can', true, {}, ''],
    ['is that of its text', false, {}, '242px'],
    ['is that of its text where nothing can be asked', undefined, {}, '242px'],
    ['is the one it is given', false, { height: '50px' }, '50px'],
  ])('%s', (_, supported, style, height) => {
    setSupport(supported)
    render(<Textarea style={style} />)
    expect(field().style.height).toBe(height)
  })

  it('follows its text and its width, not its own height', () => {
    setSupport(false)
    const { rerender, unmount } = render(<Textarea value="a" />)
    sizes.scrollHeight = 300
    act(() => resize())
    expect(field().style.height).toBe('242px')
    sizes.offsetWidth = 200
    act(() => resize())
    expect(field().style.height).toBe('302px')
    sizes.scrollHeight = 320
    fireEvent.input(field())
    expect(field().style.height).toBe('322px')
    sizes.scrollHeight = 400
    rerender(<Textarea value="a longer one" />)
    expect(field().style.height).toBe('402px')
    disconnect.mockClear()
    unmount()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('does without a way to see its width change', () => {
    setSupport(false)
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver
    const { unmount } = render(<Textarea />)
    expect(field().style.height).toBe('242px')
    unmount()
  })
})
