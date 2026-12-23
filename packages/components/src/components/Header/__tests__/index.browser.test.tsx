import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render, screen, within } from 'bun-test-env-dom'
import { type ComponentProps, createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Header, type HeaderItem, type HeaderProps } from '../index'

const items: HeaderItem[] = [
  { href: '/docs', label: 'Docs' },
  {
    items: [
      { href: '/products/pay', label: 'Pay' },
      { href: '/products/send', label: 'Send' },
    ],
    label: 'Products',
  },
  { items: [{ href: '/team', label: 'Team' }], label: 'About' },
]
const Site = (props: Partial<HeaderProps>) => (
  <Header items={items} logo={<b>Logo</b>} {...props} />
)
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const header = () => screen.getByRole('banner')
const bar = () =>
  within(screen.getAllByRole('navigation', { hidden: true })[0]!)
const panel = () => screen.queryByRole('dialog', { hidden: true })
const name = (label: string, within_ = bar()) =>
  within_.getByRole('button', { name: label })
const expanded = (label: string, within_ = bar()) =>
  name(label, within_).getAttribute('aria-expanded')
const openPanel = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open the menu' }))
  return within(panel()!)
}
const restores: (() => void)[] = []
/** Overrides what elements have until the test ends */
function stub(name: string, descriptor: PropertyDescriptor) {
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)
  Object.defineProperty(HTMLElement.prototype, name, {
    configurable: true,
    ...descriptor,
  })
  restores.push(() => {
    if (own) Object.defineProperty(HTMLElement.prototype, name, own)
    else Reflect.deleteProperty(HTMLElement.prototype, name)
  })
}
/** Whether the browser would follow a link that is clicked; it does not here */
function follows(element: HTMLElement, keys?: MouseEventInit) {
  const stop = mock((event: Event) => {
    const follow = !event.defaultPrevented
    event.preventDefault()
    return follow
  })
  window.addEventListener('click', stop, { once: true })
  fireEvent.click(element, keys)
  return stop.mock.results[0]?.value
}

describe('Header', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
    while (restores.length) restores.pop()?.()
  })

  it.each<[string, Partial<HeaderProps>]>([
    ['a bar', { current: '/docs' }],
    ['a bar over the page', { overlay: true, themeButton: false }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Site {...props} />)
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it.each<[string, string | undefined, string[]]>([
    ['nothing', undefined, []],
    ['a page', '/docs', ['Docs']],
    ['what a page is under', '/team', ['About']],
  ])('marks %s', (_, current, marked) => {
    const { container } = render(<Site current={current} />)
    const found = [...container.querySelectorAll('[aria-current]')]
    expect(found.map((element) => element.textContent)).toEqual(marked)
  })

  describe('in the bar', () => {
    it('shows pages under a mouse, and waits before they go', () => {
      render(<Site current="/products/pay" />)
      const products = name('Products').closest('li')!
      const enter = (element: Element, pointerType = 'mouse') =>
        fireEvent.pointerEnter(element, { pointerType })
      const leave = (element: Element, pointerType = 'mouse') =>
        fireEvent.pointerLeave(element, { pointerType })
      enter(products, 'touch')
      expect(expanded('Products')).toBe('false')
      enter(products)
      expect(expanded('Products')).toBe('true')
      expect(bar().getByText('Pay')).toHaveAttribute('aria-current', 'page')
      leave(products, 'touch')
      leave(products)
      pass(149)
      enter(products)
      pass(500)
      expect(expanded('Products')).toBe('true')

      // Straight to another one, which stays
      leave(products)
      enter(name('About').closest('li')!)
      expect(expanded('Products')).toBe('false')
      pass(150)
      expect(expanded('About')).toBe('true')
      expect(bar().queryByText('Pay')).toBeNull()
    })

    it.each<[string, string, number, string]>([
      ['a mouse, which has them open already', 'mouse', 1, 'true'],
      ['a finger', 'touch', 1, 'false'],
      ['keys', 'mouse', 0, 'false'],
    ])('are toggled by %s', (_, pointerType, detail, second) => {
      render(<Site />)
      const press = () => {
        fireEvent.pointerDown(name('Products'), { pointerType })
        fireEvent.click(name('Products'), { detail })
      }
      press()
      expect(expanded('Products')).toBe('true')
      press()
      expect(expanded('Products')).toBe(second)
    })

    it.each<[string, () => void, boolean]>([
      [
        'Escape',
        () => fireEvent.keyDown(bar().getByText('Pay'), { key: 'Escape' }),
        true,
      ],
      ['a press outside', () => fireEvent.pointerDown(document.body), false],
      ['focus elsewhere', () => screen.getByText('After').focus(), false],
      ['going to a page', () => void follows(bar().getByText('Pay')), false],
    ])('go by %s', (_, close, back) => {
      render(
        <>
          <Site />
          <button>After</button>
        </>,
      )
      fireEvent.keyDown(name('Products'), { key: 'Escape' })
      act(() => name('Products').focus())
      fireEvent.click(name('Products'))
      act(() => bar().getByText('Pay').focus())
      fireEvent.pointerDown(bar().getByText('Pay'))
      fireEvent.keyDown(bar().getByText('Pay'), { key: 'a' })
      expect(expanded('Products')).toBe('true')
      act(close)
      expect(expanded('Products')).toBe('false')
      if (back) expect(name('Products')).toHaveFocus()
      pass(150)
      expect(bar().queryByText('Pay')).toBeNull()
    })
  })

  describe('in the panel', () => {
    it('opens over the page, and gives focus back', () => {
      render(<Site />)
      const opener = screen.getByRole('button', { name: 'Open the menu' })
      opener.focus()
      const inside = openPanel()
      expect(opener).toHaveAttribute('aria-expanded', 'true')
      expect(panel()).toHaveAccessibleName('Main')
      const close = inside.getByRole('button', { name: 'Close the menu' })
      expect(close).toHaveFocus()
      fireEvent.click(close)
      pass(199)
      expect(panel()).toBeInTheDocument()
      pass(1)
      expect(panel()).toBeNull()
      expect(opener).toHaveFocus()

      openPanel()
      fireEvent(panel()!, new Event('cancel', { cancelable: true }))
      expect(opener).toHaveAttribute('aria-expanded', 'false')
    })

    it('unfolds one item at a time, the one with the current page at first', () => {
      render(<Site current="/products/send" />)
      const inside = openPanel()
      expect(expanded('Products', inside)).toBe('true')
      expect(inside.getByText('Send')).toHaveAttribute('aria-current', 'page')
      fireEvent.click(name('About', inside))
      expect(expanded('Products', inside)).toBe('false')
      expect(expanded('About', inside)).toBe('true')
      fireEvent.click(name('About', inside))
      expect(expanded('About', inside)).toBe('false')
    })

    it('keeps the item that is pressed on the screen, as one over it folds', () => {
      const scrollIntoView = mock()
      stub('scrollIntoView', { value: scrollIntoView })
      render(<Site current="/products/send" />)
      const inside = openPanel()
      fireEvent.click(name('About', inside))
      pass(199)
      expect(scrollIntoView).not.toHaveBeenCalled()
      pass(1)
      expect(scrollIntoView.mock.contexts).toEqual([name('About', inside)])
      expect(scrollIntoView.mock.calls[0]?.[0]).toMatchObject({
        block: 'nearest',
      })
    })

    it('goes by a press beside it', () => {
      render(<Site />)
      const inside = openPanel()
      fireEvent.click(inside.getByRole('navigation'))
      expect(document.querySelector('[aria-haspopup]')).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      fireEvent.click(panel()!)
      expect(document.querySelector('[aria-haspopup]')).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })
  })

  describe('with a layout', () => {
    /** Items of 240px beside a logo of 100px, in a row as wide as given */
    let row = 0
    /** What watches the row, and the scrollbar of an open panel */
    const watching = new Map<object, () => void>()
    const measure = () => {
      for (const callback of watching.values()) callback()
    }
    const own = globalThis.ResizeObserver
    const sheet = document.createElement('style')
    beforeEach(() => {
      const rect = spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      rect.mockImplementation(function (this: HTMLElement) {
        return new DOMRect(
          this.tagName === 'LI' ? 900 : 0,
          0,
          this.tagName === 'UL' ? 240 : 100,
          64,
        )
      })
      sheet.textContent = '.row { padding: 0 40px }'
      document.head.append(sheet)
      stub('offsetWidth', { get: () => 240 })
      stub('clientWidth', { get: () => row })
      globalThis.ResizeObserver = class {
        constructor(callback: () => void) {
          watching.set(this, callback)
        }
        observe() {}
        disconnect() {
          watching.delete(this)
        }
      } as unknown as typeof ResizeObserver
    })
    afterEach(() => {
      globalThis.ResizeObserver = own
      sheet.remove()
    })
    const Row = (props: Partial<HeaderProps>) => (
      <Site classNames={{ bar: 'row' }} {...props} />
    )

    it.each<[string, Partial<HeaderProps>, number]>([
      // 80 for the row, 100 for the logo, 240 for the items, and 32 on both sides of them
      ['nothing', { themeButton: false }, 484],
      ['a theme button', {}, 584],
      ['more', { end: <i>End</i> }, 584],
    ])(
      'has items in a panel without room for them beside %s',
      (_, props, most) => {
        row = most
        render(<Row {...props} />)
        const nav = screen.getAllByRole('navigation', { hidden: true })[0]!
        const fitting = nav.className
        row = most - 1
        act(() => measure())
        expect(nav.className).not.toBe(fitting)
        openPanel()
        row = most
        act(() => measure())
        expect(nav.className).toBe(fitting)
        pass(200)
        expect(panel()).toBeNull()
      },
    )

    it.each<[number, string]>([
      [1280, '0px'],
      // 240 from its start and 8 from the edge
      [1000, '-148px'],
    ])('keeps pages under an item on a screen of %d', (width, shift) => {
      row = width
      render(<Row />)
      fireEvent.click(name('Products'))
      expect(
        bar()
          .getByText('Pay')
          .closest('ul')
          ?.style.getPropertyValue('--headerShift'),
      ).toBe(shift)
    })
  })

  it.each<[string, MouseEventInit, string[]]>([
    ['tells where it goes, and closes the panel', {}, ['/docs']],
    ['leaves a new tab to the browser', { metaKey: true }, []],
    ['leaves a new tab on Windows to the browser', { ctrlKey: true }, []],
    ['leaves a new window to the browser', { shiftKey: true }, []],
    ['leaves a download to the browser', { altKey: true }, []],
  ])('%s', (_, keys, calls) => {
    const onNavigate = mock<NonNullable<HeaderProps['onNavigate']>>(
      (_href, event) => event.preventDefault(),
    )
    render(<Site onNavigate={onNavigate} />)
    const inside = openPanel()
    expect(follows(inside.getByText('Docs'), keys)).toBe(calls.length === 0)
    expect(onNavigate.mock.calls.map(([href]) => href)).toEqual(calls)
    expect(
      screen
        .getByRole('button', { hidden: true, name: 'Open the menu' })
        .getAttribute('aria-expanded'),
    ).toBe(String(calls.length === 0))
  })

  it('draws links with the component of a router', () => {
    const RouterLink = ({ children, ...props }: ComponentProps<'a'>) => (
      <a data-router {...props}>
        {children}
      </a>
    )
    render(<Site linkAs={RouterLink} />)
    openPanel()
    expect(document.querySelectorAll('a')).toHaveLength(5)
    expect(document.querySelectorAll('a[data-router]')).toHaveLength(5)
  })

  it('is clear at the top of the page alone, and with nothing open', () => {
    const picture = () => screen.queryByText('White logo')
    const own = globalThis.IntersectionObserver
    let tell = (_: { isIntersecting: boolean }[]) => {}
    const disconnect = mock()
    globalThis.IntersectionObserver = class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        tell = callback
      }
      disconnect = disconnect
      observe = mock()
    } as unknown as typeof IntersectionObserver
    const clear = () => header().hasAttribute('data-clear')

    const { rerender, unmount } = render(
      <Site overlay overlayLogo={<i>White logo</i>} />,
    )
    expect(clear()).toBe(true)
    expect(picture()).toBeInTheDocument()
    fireEvent.click(name('Products'))
    expect(clear()).toBe(false)
    expect(header().style.getPropertyValue('--headerOpacity')).toBe('100%')
    fireEvent.click(name('Products'), { detail: 0 })
    expect(clear()).toBe(true)
    act(() => tell([{ isIntersecting: false }]))
    expect(clear()).toBe(false)
    expect(picture()).toBeNull()
    act(() => tell([{ isIntersecting: true }]))
    expect(clear()).toBe(true)
    rerender(<Site />)
    expect(clear()).toBe(false)
    expect(disconnect).toHaveBeenCalledTimes(1)
    unmount()
    globalThis.IntersectionObserver = own
  })

  it.each<[string, boolean, string[]]>([
    ['200ms', false, ['0s', '200ms', '200ms', '0s']],
    ['no time where motion is reduced', true, ['0s', '0s', '0s', '0s']],
  ])(
    'takes %s to get a background, but none as the page opens',
    (_, reduced, times) => {
      spyOn(window, 'matchMedia').mockReturnValue({
        matches: reduced,
      } as MediaQueryList)
      const motion = () => header().style.getPropertyValue('--headerMotion')
      render(<Site overlay />)
      const press = () => fireEvent.click(name('Products'), { detail: 0 })
      press()
      const seen = [motion()]
      pass(100)
      press()
      seen.push(motion())
      pass(199)
      seen.push(motion())
      pass(1)
      seen.push(motion())
      expect(seen).toEqual(times)
    },
  )

  it.each([
    [undefined, '100%'],
    [90, '90%'],
    [10, '80%'],
    [200, '100%'],
  ])('covers the page by %p as %s', (opacity, covered) => {
    render(<Site opacity={opacity} />)
    expect(header().style.getPropertyValue('--headerOpacity')).toBe(covered)
  })

  it('takes words, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLElement>()
    const colors = {
      active: 'plum',
      background: 'ivory',
      border: 'khaki',
      panelBackground: 'azure',
      primary: 'blue',
      primaryBackground: 'beige',
      primaryFocus: 'teal',
      text: 'black',
    }
    const { container } = render(
      <Site
        ref={ref}
        className="own"
        classNames={{
          bar: 'bar',
          item: 'item',
          panel: 'panel',
          subItem: 'sub',
        }}
        colors={colors}
        end={<i>End</i>}
        id="top"
        labels={{
          close: '메뉴 닫기',
          dark: '다크 모드로',
          light: '라이트 모드로',
          menu: '주 메뉴',
          open: '메뉴 열기',
        }}
      />,
    )
    const count = (className: string) =>
      container.querySelectorAll(`.${className}`).length
    expect(ref.current).toBe(header())
    expect(header()).toHaveClass('own')
    expect(header()).toHaveAttribute('id', 'top')
    expect(header()).toHaveTextContent('End')
    expect(['bar', 'item', 'sub', 'panel'].map(count)).toEqual([1, 3, 0, 0])
    fireEvent.click(screen.getByRole('button', { name: '메뉴 열기' }))
    expect(['item', 'sub', 'panel'].map(count)).toEqual([6, 3, 1])
    expect(panel()).toHaveAccessibleName('주 메뉴')
    expect(
      within(panel()!).getByRole('button', { name: '메뉴 닫기' }),
    ).toBeInTheDocument()
    expect(within(panel()!).getByText('다크 모드로')).toBeInTheDocument()
    expect(within(panel()!).getByText('Logo')).toBeInTheDocument()
    const style = header().getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
