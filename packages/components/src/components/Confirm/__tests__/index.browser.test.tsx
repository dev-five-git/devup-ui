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
import { act, createEvent, fireEvent, render, screen } from 'bun-test-env-dom'
import { createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Confirm, type ConfirmProps } from '../index'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const dialog = () => screen.getByRole('alertdialog') as HTMLDialogElement

function Page(props: Partial<ConfirmProps>) {
  return (
    <>
      <button>Delete</button>
      <Confirm
        onCancel={() => {}}
        onConfirm={() => {}}
        open
        title="Delete it?"
        {...props}
      />
    </>
  )
}

describe('Confirm', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  it.each([
    ['a question', { children: 'It cannot be undone.' }],
    ['what cannot be undone', { danger: true }],
    ['something to read', { onCancel: undefined }],
    ['no sign', { icon: null }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Page {...props} />)
    // React numbers its ids in the order components render
    const html = stableAnimations(container)
    for (const element of html.querySelectorAll('[id]')) element.id = 'id'
    for (const name of ['aria-labelledby', 'aria-describedby']) {
      html.querySelector(`[${name}]`)?.setAttribute(name, 'id')
    }

    expect(html).toMatchSnapshot()
  })

  it('is a modal named by its title and described by its message', () => {
    const showModal = spyOn(HTMLDialogElement.prototype, 'showModal')
    render(<Page>It cannot be undone.</Page>)

    expect(showModal).toHaveBeenCalledTimes(1)
    expect(dialog()).toHaveAccessibleName('Delete it?')
    expect(dialog()).toHaveAccessibleDescription('It cannot be undone.')
  })

  it('renders nothing until it is open', () => {
    render(<Page open={false} />)

    expect(screen.queryByRole('alertdialog', { hidden: true })).toBeNull()
  })

  it.each([
    ['cancel', {}, 'Cancel'],
    ['confirm when there is no cancel', { onCancel: undefined }, 'Confirm'],
  ])('starts on %s and gives focus back', (_, props, first) => {
    const { rerender } = render(<Page {...props} open={false} />)
    const before = screen.getByRole('button', { name: 'Delete' })
    before.focus()

    rerender(<Page {...props} />)
    expect(screen.getByRole('button', { name: first })).toHaveFocus()
    rerender(<Page {...props} open={false} />)
    pass(160)
    expect(before).toHaveFocus()
  })

  it.each([
    ['Cancel', 'cancel'],
    ['Confirm', 'confirm'],
  ])('answers with %s and leaves closing to its owner', (name, answer) => {
    const answers = mock()
    render(
      <Page
        onCancel={() => answers('cancel')}
        onConfirm={() => answers('confirm')}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name }))
    expect(answers.mock.calls).toEqual([[answer]])
    pass(1000)
    expect(dialog()).toBeInTheDocument()
  })

  it.each([
    ['cancels', true, 'cancel'],
    ['confirms when there is no cancel', false, 'confirm'],
  ])('%s on Escape', (_, cancels, answer) => {
    const answers = mock()
    render(
      <Page
        onCancel={cancels ? () => answers('cancel') : undefined}
        onConfirm={() => answers('confirm')}
      />,
    )
    // What a browser makes of Escape
    const cancel = createEvent('cancel', dialog(), { cancelable: true })

    fireEvent(dialog(), cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(answers.mock.calls).toEqual([[answer]])
  })

  it('opens again when the browser closes it, and cancels', () => {
    const onCancel = mock()
    render(<Page onCancel={onCancel} />)

    act(() => dialog().close())
    fireEvent(dialog(), new Event('close'))
    expect(dialog().open).toBe(true)
    expect(onCancel).toHaveBeenCalledTimes(1)
    // One that came late, for a dialog that is open
    fireEvent(dialog(), new Event('close'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('leaves the cancel event of a field in it alone', () => {
    const onCancel = mock()
    render(
      <Page onCancel={onCancel}>
        <input aria-label="File" type="file" />
      </Page>,
    )

    fireEvent(
      screen.getByLabelText('File'),
      new Event('cancel', { bubbles: true }),
    )
    expect(onCancel).not.toHaveBeenCalled()
  })

  describe('a press', () => {
    const IN = { clientX: 150, clientY: 150 }
    const OUT = { clientX: 20, clientY: 20 }
    const press = (from: object, to: object, detail = 1) => {
      fireEvent.pointerDown(dialog(), from)
      fireEvent.click(dialog(), { detail, ...to })
    }
    const open = (props: Partial<ConfirmProps> = {}) => {
      const answers = { onCancel: mock(), onConfirm: mock() }
      render(<Page {...answers} {...props} />)
      dialog().getBoundingClientRect = () => new DOMRect(100, 100, 100, 100)
      return answers
    }

    it.each([
      ['left', { clientX: 99, clientY: 150 }],
      ['right', { clientX: 201, clientY: 150 }],
      ['top', { clientX: 150, clientY: 99 }],
      ['bottom', { clientX: 150, clientY: 201 }],
    ])('cancels outside, on the %s', (_, at) => {
      const { onCancel, onConfirm } = open()
      press(at, at)
      expect(onCancel).toHaveBeenCalledTimes(1)
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('stands for the only button without one to cancel', () => {
      const { onConfirm } = open({ onCancel: undefined })
      press(OUT, OUT)
      expect(onConfirm).toHaveBeenCalledTimes(1)
    })

    it('leaves it open where it is in it, or began or ended there', () => {
      const { onCancel } = open()
      press(IN, IN)
      press(IN, OUT)
      press(OUT, IN)
      const title = screen.getByText('Delete it?')
      fireEvent.pointerDown(title, OUT)
      fireEvent.click(title, OUT)
      expect(onCancel).not.toHaveBeenCalled()
    })

    it('leaves it open where it is the second one on what opened it', () => {
      const { onCancel } = open()
      press(OUT, OUT, 2)
      expect(onCancel).not.toHaveBeenCalled()
    })

    it('goes to its owner as well', () => {
      const onClick = mock()
      const onPointerDown = mock()
      const { onCancel } = open({ onClick, onPointerDown })
      press(OUT, OUT)
      expect(onClick).toHaveBeenCalledTimes(1)
      expect(onPointerDown).toHaveBeenCalledTimes(1)
      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  it.each([
    [false, 159],
    [true, 0],
  ])('goes after its motion, with reduced motion %p', (reduced, until) => {
    spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: reduced, media: query }) as MediaQueryList,
    )
    const { rerender } = render(<Page />)
    expect(dialog().className).toContain('200ms')

    rerender(<Page open={false} />)
    expect(dialog().className).toContain('160ms')
    if (until) {
      pass(until)
      expect(dialog()).toBeInTheDocument()
    }
    pass(reduced ? 0 : 1)
    expect(screen.queryByRole('alertdialog', { hidden: true })).toBeNull()
  })

  it('stays when it opens again on its way out', () => {
    const { rerender } = render(<Page />)
    rerender(<Page open={false} />)
    pass(100)
    rerender(<Page />)
    pass(1000)

    expect(dialog().className).toContain('200ms')
  })

  it.each([
    ['no scrollbar', 0, 0, ''],
    ['a scrollbar of 15px', 15, 0, '15px'],
    // `scrollbar-gutter: stable` keeps the room of a scrollbar that is gone
    ['a scrollbar whose room stays', 15, 15, ''],
  ])('holds the page behind it with %s', (_, width, kept, padding) => {
    const { style } = document.documentElement
    const own = Object.getOwnPropertyDescriptor(
      document.documentElement,
      'offsetWidth',
    )
    Object.defineProperty(document.documentElement, 'offsetWidth', {
      configurable: true,
      get: () =>
        window.innerWidth - (style.overflow === 'hidden' ? kept : width),
    })
    try {
      style.overflow = 'clip'
      const { unmount } = render(<Page />)
      expect(style.overflow).toBe('hidden')
      expect(style.paddingRight).toBe(padding)

      unmount()
      expect(style.overflow).toBe('clip')
      expect(style.paddingRight).toBe('')
    } finally {
      style.overflow = ''
      if (own) {
        Object.defineProperty(document.documentElement, 'offsetWidth', own)
      } else Reflect.deleteProperty(document.documentElement, 'offsetWidth')
    }
  })

  it('takes focus on a message only while it scrolls', () => {
    const height = { current: 100 }
    const { ResizeObserver } = globalThis
    const sizes = (['clientHeight', 'scrollHeight'] as const).map(
      (name) =>
        [
          name,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
        ] as const,
    )
    // Of the message, and of its scrollbar
    const watching = new Map<object, () => void>()
    const resize = () => {
      for (const callback of watching.values()) callback()
    }
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        watching.set(this, callback)
      }
      observe() {}
      unobserve() {}
      disconnect() {
        watching.delete(this)
      }
    } as unknown as typeof ResizeObserver
    Object.defineProperties(HTMLElement.prototype, {
      clientHeight: { configurable: true, get: () => height.current },
      scrollHeight: { configurable: true, get: () => 300 },
    })
    try {
      const { unmount } = render(<Page>Terms</Page>)
      const message = screen.getByText('Terms')
      expect(message).toHaveAttribute('tabindex', '0')
      expect(message).not.toContainElement(screen.getByText('Delete it?'))

      height.current = 300
      act(() => resize())
      expect(message).not.toHaveAttribute('tabindex')

      unmount()
      expect(watching.size).toBe(0)
      Reflect.deleteProperty(globalThis, 'ResizeObserver')
      render(<Page>Terms</Page>)
      expect(screen.getByText('Terms')).not.toHaveAttribute('tabindex')
    } finally {
      globalThis.ResizeObserver = ResizeObserver
      for (const [name, own] of sizes) {
        if (own) Object.defineProperty(HTMLElement.prototype, name, own)
        else Reflect.deleteProperty(HTMLElement.prototype, name)
      }
    }
  })

  it.each(['wheel', 'touchmove'])(
    'keeps %s from scripts that scroll the page',
    (type) => {
      const onPage = mock()
      window.addEventListener(type, onPage)
      try {
        render(<Page />)
        fireEvent(
          screen.getByRole('button', { name: 'Cancel' }),
          new Event(type, { bubbles: true }),
        )
        expect(onPage).not.toHaveBeenCalled()
      } finally {
        window.removeEventListener(type, onPage)
      }
    },
  )

  it('takes labels, an icon, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDialogElement>()
    render(
      <Page
        ref={ref}
        cancelLabel="취소"
        className="outer"
        classNames={{
          buttons: 'buttons',
          icon: 'icon',
          message: 'message',
          title: 'title',
        }}
        colors={{
          backdrop: 'navy',
          background: 'ivory',
          icon: 'pink',
          primary: 'red',
          text: 'tan',
          title: 'gold',
        }}
        confirmLabel="삭제"
        data-testid="confirm"
        icon={<i>!</i>}
      >
        Message
      </Page>,
    )
    const style = ref.current?.getAttribute('style')

    expect(ref.current).toBe(dialog())
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'confirm')
    expect(ref.current?.querySelector('.icon')).toHaveTextContent('!')
    expect(ref.current?.querySelector('.title')).toHaveTextContent('Delete it?')
    expect(ref.current?.querySelector('.message')).toHaveTextContent('Message')
    expect(ref.current?.querySelector('.buttons')).toHaveTextContent('취소삭제')
    for (const [name, color] of [
      ['confirmBackdrop', 'navy'],
      ['containerBackground', 'ivory'],
      ['confirmIcon', 'pink'],
      ['primary', 'red'],
      ['text', 'tan'],
      ['title', 'gold'],
    ]) {
      expect(style).toContain(`--${name}: ${color}`)
    }
  })
})
