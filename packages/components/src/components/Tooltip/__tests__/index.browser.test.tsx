import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Tooltip } from '../index'

const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

const restores: (() => void)[] = []

/** Overrides a getter until the test ends; Bun's `spyOn` does not take accessors */
function stubGetter(target: object, name: string, get: () => unknown) {
  const own = Object.getOwnPropertyDescriptor(target, name)
  Object.defineProperty(target, name, { configurable: true, get })
  restores.push(() => {
    if (own) Object.defineProperty(target, name, own)
    else Reflect.deleteProperty(target, name)
  })
}

/** Lays the page out: a screen, a 16px trigger at the left and top given, and a 200px by 36px tooltip */
function layOut(screen: { width: number }, left: number, top = 400) {
  const root = document.documentElement
  stubGetter(root, 'clientWidth', () => screen.width)
  stubGetter(root, 'clientHeight', () => 800)
  stubGetter(HTMLElement.prototype, 'offsetWidth', () => 200)
  stubGetter(HTMLElement.prototype, 'offsetHeight', () => 36)
  const rect = spyOn(HTMLElement.prototype, 'getBoundingClientRect')
  rect.mockReturnValue(new DOMRect(left, top, 16, 16))
  restores.push(() => rect.mockRestore())
}

afterEach(() => {
  while (restores.length) restores.pop()?.()
})

describe('Tooltip', () => {
  it('renders a hidden and a shown tooltip', () => {
    expect(
      stableAnimations(
        render(
          <Tooltip content="Copy" id="hidden">
            <button>Copy</button>
          </Tooltip>,
        ).container,
      ),
    ).toMatchSnapshot()
    expect(
      stableAnimations(
        render(
          <Tooltip content="Copy" defaultOpen id="shown" placement="right">
            <button>Copy</button>
          </Tooltip>,
        ).container,
      ),
    ).toMatchSnapshot()
  })

  it('describes its trigger', () => {
    const { getByRole } = render(
      <Tooltip content="Copies the link" id="tip">
        <button aria-describedby="hint">Copy</button>
      </Tooltip>,
    )

    expect(getByRole('button')).toHaveAttribute('aria-describedby', 'hint tip')
    expect(getByRole('tooltip', { hidden: true })).toHaveAttribute('id', 'tip')
  })

  it('keeps the props and the ref of its trigger', () => {
    const ref = createRef<HTMLButtonElement>()
    const { getByRole } = render(
      <Tooltip content="Copy">
        <button ref={ref} className="trigger" type="button">
          Copy
        </button>
      </Tooltip>,
    )

    expect(ref.current).toBe(getByRole('button') as HTMLButtonElement)
    expect(ref.current).toHaveClass('trigger')
    expect(ref.current).toHaveAttribute('type', 'button')
  })

  it('opens on focus and closes on blur at once', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange}>
        <button>Copy</button>
      </Tooltip>,
    )

    expect(queryByRole('tooltip')).toBeNull()
    fireEvent.focus(getByRole('button', { name: 'Copy' }))
    expect(getByRole('tooltip')).toHaveTextContent('Copy')
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    fireEvent.blur(getByRole('button', { name: 'Copy' }))
    expect(queryByRole('tooltip')).toBeNull()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(onOpenChange).toHaveBeenCalledTimes(2)
  })

  it('opens and closes after a delay on hover', async () => {
    const { container, getByRole, queryByRole } = render(
      <Tooltip closeDelay={10} content="Copy" openDelay={10}>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseEnter(wrapper)
    expect(queryByRole('tooltip')).toBeNull()
    await wait(30)
    expect(getByRole('tooltip')).toBeInTheDocument()

    fireEvent.mouseLeave(wrapper)
    expect(getByRole('tooltip')).toBeInTheDocument()
    await wait(30)
    expect(queryByRole('tooltip')).toBeNull()
  })

  it('stays open when the pointer comes back before it closes', async () => {
    const { container, getByRole } = render(
      <Tooltip closeDelay={10} content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseLeave(wrapper)
    fireEvent.mouseEnter(getByRole('tooltip'))
    await wait(30)
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it('opens and closes at once without delays', () => {
    const { container, getByRole, queryByRole } = render(
      <Tooltip closeDelay={0} content="Copy" openDelay={0}>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseEnter(wrapper)
    expect(getByRole('tooltip')).toBeInTheDocument()
    fireEvent.mouseLeave(wrapper)
    expect(queryByRole('tooltip')).toBeNull()
  })

  it('closes on Escape wherever focus is', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" defaultOpen onOpenChange={onOpenChange}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.keyDown(document, { key: 'Enter' })
    expect(getByRole('tooltip')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(queryByRole('tooltip')).toBeNull()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('follows a controlled open state', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole, rerender } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange} open={false}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.focus(getByRole('button'))
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(queryByRole('tooltip')).toBeNull()

    rerender(
      <Tooltip content="Copy" onOpenChange={onOpenChange} open>
        <button>Copy</button>
      </Tooltip>,
    )
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it('shows nothing and describes nothing when disabled', () => {
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" defaultOpen disabled>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.focus(getByRole('button'))
    expect(queryByRole('tooltip', { hidden: true })).toBeNull()
    expect(getByRole('button')).not.toHaveAttribute('aria-describedby')
  })

  it.each([
    ['top', 'top', 'center'],
    ['top-start', 'top', 'start'],
    ['top-end', 'top', 'end'],
    ['bottom', 'bottom', 'center'],
    ['bottom-start', 'bottom', 'start'],
    ['bottom-end', 'bottom', 'end'],
    ['left', 'left', 'center'],
    ['left-start', 'left', 'start'],
    ['left-end', 'left', 'end'],
    ['right', 'right', 'center'],
    ['right-start', 'right', 'start'],
    ['right-end', 'right', 'end'],
  ] as const)('places the tooltip on the %s', (placement, side, align) => {
    const ref = createRef<HTMLDivElement>()
    render(
      <Tooltip ref={ref} content="Copy" defaultOpen placement={placement}>
        <button>Copy</button>
      </Tooltip>,
    )

    expect(ref.current).toHaveAttribute('data-side', side)
    expect(ref.current).toHaveAttribute('data-align', align)
  })

  it.each([
    ['touch', true],
    ['mouse', false],
  ])(
    'a %s press on the trigger opening it at once is %p',
    (pointerType, opens) => {
      const onOpenChange = mock()
      const { getByRole, queryByRole } = render(
        <Tooltip content="Copy" onOpenChange={onOpenChange}>
          <button>Copy</button>
        </Tooltip>,
      )

      fireEvent.pointerUp(getByRole('button', { name: 'Copy' }), {
        pointerType,
      })
      expect(queryByRole('tooltip') !== null).toBe(opens)
      expect(onOpenChange).toHaveBeenCalledTimes(opens ? 1 : 0)
    },
  )

  it('closes from its close button and opens again on touch', () => {
    const { getByRole, queryByRole } = render(
      <Tooltip closeLabel="닫기" content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )
    const close = getByRole('button', { name: '닫기' })

    // Pressing it leaves focus on the trigger, whose blur would close it first
    expect(fireEvent.mouseDown(close)).toBe(false)
    fireEvent.click(close)
    expect(queryByRole('tooltip')).toBeNull()

    fireEvent.pointerUp(getByRole('button', { name: 'Copy' }), {
      pointerType: 'touch',
    })
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it('closes on a press outside, not on one inside', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" defaultOpen onOpenChange={onOpenChange}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.pointerDown(getByRole('tooltip'))
    expect(getByRole('tooltip')).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(queryByRole('tooltip')).toBeNull()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it('stays open while focus moves inside it', () => {
    const { getByRole } = render(
      <Tooltip content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.blur(getByRole('button', { name: 'Copy' }), {
      relatedTarget: getByRole('button', { name: 'Close' }),
    })
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it.each([
    ['moves inside the right edge', 'top', 340, 400, 'top', '-66px'],
    ['moves inside the left edge', 'top', 40, 400, 'top', '60px'],
    ['goes to the opposite side', 'right', 300, 400, 'left', '0px'],
    ['goes above without room beside', 'right', 187, 400, 'top', '0px'],
    ['goes below without room above', 'top', 187, 20, 'bottom', '0px'],
  ] as const)('%s', (_, placement, left, top, side, shift) => {
    layOut({ width: 390 }, left, top)
    const ref = createRef<HTMLDivElement>()
    render(
      <Tooltip ref={ref} content="Copy" defaultOpen placement={placement}>
        <button>Copy</button>
      </Tooltip>,
    )

    expect(ref.current).toHaveAttribute('data-side', side)
    expect(ref.current?.style.getPropertyValue('--tooltipShift')).toBe(shift)
  })

  it.each([
    ['the screen changes size', () => fireEvent(window, new Event('resize'))],
    [
      'something around it scrolls',
      () => fireEvent(document.body, new Event('scroll')),
    ],
  ])('finds its place again when %s', (_, happens) => {
    const screen = { width: 1440 }
    layOut(screen, 300)
    const ref = createRef<HTMLDivElement>()
    render(
      <Tooltip ref={ref} content="Copy" defaultOpen placement="right">
        <button>Copy</button>
      </Tooltip>,
    )
    expect(ref.current).toHaveAttribute('data-side', 'right')

    // Where it is already
    happens()
    expect(ref.current).toHaveAttribute('data-side', 'right')
    screen.width = 390
    happens()
    expect(ref.current).toHaveAttribute('data-side', 'left')
  })

  it('stays, closed, while it fades out', async () => {
    const ref = createRef<HTMLDivElement>()
    render(
      <Tooltip ref={ref} content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )
    expect(ref.current).not.toHaveAttribute('data-closing')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(ref.current).toHaveAttribute('hidden')
    expect(ref.current).toHaveAttribute('data-closing')
    await wait(200)
    expect(ref.current).not.toHaveAttribute('data-closing')
  })

  it('stays open when it opens again while it fades out', async () => {
    const ref = createRef<HTMLDivElement>()
    const { getByRole } = render(
      <Tooltip ref={ref} content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.focus(getByRole('button', { name: 'Copy' }))
    expect(ref.current).not.toHaveAttribute('data-closing')
    await wait(200)
    expect(ref.current).not.toHaveAttribute('hidden')
  })

  it('does not reopen for a hover that follows an open tooltip', async () => {
    const onOpenChange = mock()
    const { container, getByRole } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange} openDelay={10}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.focus(getByRole('button', { name: 'Copy' }))
    fireEvent.mouseEnter(container.firstElementChild as HTMLElement)
    await wait(30)
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  it('clears a pending timer when it unmounts', async () => {
    const onOpenChange = mock()
    const { container, unmount } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange} openDelay={10}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.mouseEnter(container.firstElementChild as HTMLElement)
    unmount()
    await wait(30)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Tooltip
        ref={ref}
        className="bubble"
        classNames={{ wrapper: 'wrapper', close: 'close' }}
        colors={{ background: 'black', text: 'white' }}
        content="Copy"
        data-testid="tooltip"
        defaultOpen
      >
        <button>Copy</button>
      </Tooltip>,
    )
    expect(ref.current).toContainElement(
      container.querySelector('[role=tooltip]'),
    )
    expect(ref.current).toContainElement(container.querySelector('.close'))
    expect(ref.current).toHaveClass('bubble')
    expect(ref.current).toHaveAttribute('data-testid', 'tooltip')
    expect(container.querySelector('.wrapper')).toContainElement(ref.current)
    expect(ref.current?.getAttribute('style')).toContain(
      '--tooltipBackground: black',
    )
    expect(ref.current?.getAttribute('style')).toContain('--tooltipText: white')
  })
})
