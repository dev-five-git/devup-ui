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
import { act, fireEvent, render, screen } from 'bun-test-env-dom'
import { createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import {
  type SnackbarContextValue,
  type SnackbarOptions,
  useSnackbar,
} from '../../../contexts/useSnackbar'
import {
  Snackbar,
  SnackbarProvider,
  type SnackbarProviderProps,
} from '../index'

/** Renders a provider and gives its `show` and `close`, which a test calls outside React */
function provide(props?: Omit<SnackbarProviderProps, 'children'>) {
  let context: SnackbarContextValue | undefined
  function Reader() {
    context = useSnackbar()
    return <button>Outside</button>
  }
  render(
    <SnackbarProvider {...props}>
      <Reader />
    </SnackbarProvider>,
  )
  return {
    show: (options: SnackbarOptions | string) => {
      let id = ''
      act(() => {
        id =
          context?.show(
            typeof options === 'string' ? { message: options } : options,
          ) ?? ''
      })
      return id
    },
    close: (id: string) => act(() => context?.close(id)),
  }
}

const place = () => document.querySelector<HTMLElement>('[aria-live]')!
const messages = () =>
  [...place().children].map((element) => element.textContent)
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))

describe('Snackbar', () => {
  it.each([
    ['success', 'status'],
    ['error', 'alert'],
    ['warning', 'status'],
  ] as const)('renders %s as %s', (type, role) => {
    const { container, getByRole } = render(
      <Snackbar type={type}>Message</Snackbar>,
    )

    expect(container).toMatchSnapshot()
    expect(getByRole(role)).toHaveTextContent('Message')
  })

  it('renders a button', () => {
    const onClick = mock()
    const { container, getByRole } = render(
      <Snackbar action={{ label: 'Undo', onClick }}>Deleted</Snackbar>,
    )

    expect(container).toMatchSnapshot()
    fireEvent.click(getByRole('button', { name: 'Undo' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Snackbar
        ref={ref}
        action={{ label: 'Undo', onClick: () => {} }}
        className="outer"
        classNames={{ action: 'action', icon: 'icon', message: 'message' }}
        colors={{
          action: 'red',
          background: 'blue',
          icon: 'pink',
          text: 'tan',
        }}
        data-testid="snackbar"
      >
        Deleted
      </Snackbar>,
    )
    const style = ref.current?.getAttribute('style')

    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'snackbar')
    for (const name of ['action', 'icon', 'message']) {
      expect(container.querySelectorAll(`.${name}`)).toHaveLength(1)
    }
    expect(style).toContain('--snackBg: blue')
    expect(style).toContain('--snackText: tan')
    expect(style).toContain('--snackLink: red')
    expect(style).toContain('--snackIcon: pink')
  })
})

describe('SnackbarProvider', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  it('is needed by useSnackbar', () => {
    const Reader = () => {
      useSnackbar()
      return null
    }

    expect(() => render(<Reader />)).toThrow(
      'useSnackbar must be used within a SnackbarProvider',
    )
  })

  it('shows a snackbar in a place that was there before', () => {
    const { show } = provide()
    const before = place()
    expect(screen.queryByRole('region')).toBeNull()

    show('Saved')
    expect(screen.getByRole('region', { name: 'Notifications' })).toBe(before)
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    expect(stableAnimations(before)).toMatchSnapshot()
  })

  it.each([
    ['4 seconds', { message: 'a' }, {}, 4000],
    [
      '8 seconds with a button',
      { message: 'a', action: { label: 'Undo', onClick: () => {} } },
      {},
      8000,
    ],
    ['its own time', { message: 'a', duration: 500 }, {}, 500],
    ['the time of the provider', { message: 'a' }, { duration: 700 }, 700],
    [
      'the time of the provider with a button',
      { message: 'a', action: { label: 'Undo', onClick: () => {} } },
      { actionDuration: 900 },
      900,
    ],
  ])('stays for %s and fades', (_, options, props, time) => {
    const { show } = provide(props)
    show(options)

    pass(time - 1)
    expect(place().innerHTML).toContain('_d_2s')
    pass(1)
    expect(place().innerHTML).toContain('_d_15s')
    pass(149)
    expect(messages()).toHaveLength(1)
    pass(1)
    expect(messages()).toEqual([])
  })

  it.each([null, Number.POSITIVE_INFINITY])(
    'stays until it is closed with a duration of %p',
    (duration) => {
      const { close, show } = provide()
      const id = show({ duration, message: 'Uploading' })
      show({ duration, message: 'Other' })

      pass(1_000_000)
      expect(messages()).toEqual(['Uploading', 'Other'])
      close(id)
      pass(150)
      expect(messages()).toEqual(['Other'])
    },
  )

  it('puts the newest last and lets the oldest go for one more', () => {
    const { show } = provide({ max: 2 })
    show('a')
    show('b')
    show('c')
    expect(messages()).toEqual(['a', 'b', 'c'])

    pass(150)
    expect(messages()).toEqual(['b', 'c'])
  })

  it('stops the time while the pointer is on it', () => {
    const { show } = provide()
    show('a')
    pass(3000)

    fireEvent.pointerOver(screen.getByText('a'))
    pass(60_000)
    expect(messages()).toEqual(['a'])

    fireEvent.pointerOut(screen.getByText('a'), {
      relatedTarget: document.body,
    })
    pass(999)
    expect(place().innerHTML).toContain('_d_2s')
    pass(1)
    pass(150)
    expect(messages()).toEqual([])
  })

  it('stops the time while it has focus', () => {
    const { show } = provide()
    const undo = { label: 'Undo', onClick: () => {} }
    show({ action: undo, message: 'a' })
    show({ action: undo, message: 'b' })
    const [first, second] = screen.getAllByRole('button', { name: 'Undo' })

    act(() => first.focus())
    act(() => second.focus())
    pass(60_000)
    expect(messages()).toHaveLength(2)

    act(() => second.blur())
    pass(8000)
    pass(150)
    expect(messages()).toEqual([])
  })

  it('does its action, closes and gives focus back', () => {
    const { show } = provide()
    const onClick = mock()
    const outside = screen.getByRole('button', { name: 'Outside' })
    outside.focus()
    show({ action: { label: 'Undo', onClick }, message: 'Deleted' })
    expect(outside).toHaveFocus()

    const undo = screen.getByRole('button', { name: 'Undo' })
    act(() => undo.focus())
    fireEvent.click(undo)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(outside).toHaveFocus()
    pass(150)
    expect(messages()).toEqual([])
  })

  it('lets go of focus that came from nowhere, and of the pointer', () => {
    const { show } = provide()
    show({ action: { label: 'Undo', onClick: () => {} }, message: 'a' })
    show({ message: 'b' })
    const undo = screen.getByRole('button', { name: 'Undo' })
    const matches = spyOn(HTMLElement.prototype, 'matches')
    matches.mockImplementation((selector) => selector === ':hover')

    fireEvent.pointerOver(undo)
    act(() => undo.focus())
    fireEvent.click(undo)
    expect(document.body).toHaveFocus()
    pass(4000)
    pass(150)
    expect(messages()).toEqual([])
  })

  describe('as the stack changes', () => {
    const animate = mock()
    const cancel = mock()
    const originals = (['animate', 'getAnimations'] as const).map(
      (name) =>
        [
          name,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
        ] as const,
    )
    beforeEach(() => {
      animate.mockClear()
      cancel.mockClear()
      Object.assign(HTMLElement.prototype, {
        animate,
        getAnimations: () => [{ cancel }],
      })
      // Each one is 66px above the next, up from the bottom
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          const all = [...(this.parentElement?.children ?? [])]
          return new DOMRect(0, (all.indexOf(this) - all.length) * 66, 580, 56)
        },
      )
    })
    afterEach(() => {
      for (const [name, own] of originals) {
        if (own) Object.defineProperty(HTMLElement.prototype, name, own)
        else Reflect.deleteProperty(HTMLElement.prototype, name)
      }
    })
    const slides = () =>
      animate.mock.contexts.map((element, index) => [
        (element as HTMLElement).textContent,
        (animate.mock.calls[index] as [{ transform: string[] }])[0]
          .transform[0],
      ])

    it('slides the others up for a new one and down into the gap of a gone one', () => {
      const { close, show } = provide()
      show('a')
      show('b')
      const id = show('c')
      expect(slides()).toEqual([
        ['a', 'translateY(66px)'],
        ['a', 'translateY(66px)'],
        ['b', 'translateY(66px)'],
      ])
      expect(cancel).toHaveBeenCalledTimes(3)
      expect(animate.mock.calls[0]).toEqual([
        { transform: ['translateY(66px)', 'none'] },
        { duration: 200, easing: 'ease-out' },
      ])

      animate.mockClear()
      close(id)
      expect(slides()).toEqual([])
      pass(150)
      expect(slides()).toEqual([
        ['a', 'translateY(-66px)'],
        ['b', 'translateY(-66px)'],
      ])
    })

    it('moves and goes at once with reduced motion', () => {
      spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query.includes('reduce'),
            media: query,
          }) as MediaQueryList,
      )
      const { close, show } = provide()
      const id = show('a')
      show('b')
      close(id)
      pass(0)

      expect(messages()).toEqual(['b'])
      expect(animate).not.toHaveBeenCalled()
    })
  })

  it('takes a name, a class name and colors', () => {
    const { show } = provide({
      className: 'font',
      colors: { background: 'navy' },
      label: '알림',
    })
    show('a')

    expect(screen.getByRole('region', { name: '알림' })).toHaveClass('font')
    expect(screen.getByRole('status').getAttribute('style')).toContain(
      '--snackBg: navy',
    )
  })
})
