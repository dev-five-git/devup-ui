import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef, type MouseEvent } from 'react'

import { Select, SelectContainer, SelectOption, SelectTrigger } from '../index'

// A list fades out before it is gone
const gone = () => act(() => jest.advanceTimersByTime(150))
/** In a `describe` alone: tests of other files may run in the same place, some of them by the clock */
const withFakeTimers = () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })
}

function Menu(props: Partial<React.ComponentProps<typeof Select>>) {
  return (
    <Select {...props}>
      <SelectTrigger>Pick</SelectTrigger>
      <SelectContainer>
        <SelectOption value="a">A</SelectOption>
        <SelectOption value="b">B</SelectOption>
      </SelectContainer>
    </Select>
  )
}

describe('Select open state', () => {
  withFakeTimers()
  it('tells the owner of a controlled select when a click outside closes it, and stays as the owner leaves it', () => {
    const onOpenChange = mock()
    const { container } = render(<Menu onOpenChange={onOpenChange} open />)

    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
    fireEvent.click(document.body)

    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
  })

  it('closes an uncontrolled select on a click outside and tells the owner', () => {
    const onOpenChange = mock()
    const { container } = render(
      <Menu defaultOpen onOpenChange={onOpenChange} />,
    )

    fireEvent.click(document.body)

    expect(onOpenChange).toHaveBeenCalledWith(false)
    gone()
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()
  })

  it('ignores clicks inside the select', () => {
    const onOpenChange = mock()
    const { container } = render(<Menu onOpenChange={onOpenChange} open />)

    fireEvent.click(container.querySelector('[role=listbox]')!)

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('stays open by a press on something in it that is gone with the press', () => {
    const { container } = render(<Menu defaultOpen />)
    const pressed = container.querySelector('[role=listbox]')!
    const press = new MouseEvent('click', { bubbles: true })
    // A browser has the path of the press from its start, happy-dom works it out as it is asked for
    const path: EventTarget[] = []
    for (let at: Node | null = pressed; at; at = at.parentNode) path.push(at)
    press.composedPath = () => path
    // As React does in a browser, before the press gets to the document
    container.addEventListener('click', () => pressed.remove())
    act(() => {
      pressed.dispatchEvent(press)
    })
    expect(pressed.isConnected).toBe(false)
    expect(container.querySelector('[data-select-box]')).toBeInTheDocument()
  })

  it('follows the owner of a controlled select as it opens and closes', () => {
    const { container, rerender } = render(<Menu open={false} />)
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()

    fireEvent.click(container.querySelector('[aria-haspopup=listbox]')!)
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()

    rerender(<Menu open />)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
  })
})

describe('SelectContainer position', () => {
  withFakeTimers()
  const sizes = (['offsetHeight', 'offsetWidth'] as const).map(
    (name) =>
      [
        name,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
      ] as const,
  )
  // Sizes left on every element would lay out the tests that run after these
  afterEach(() => {
    for (const [name, own] of sizes) {
      if (own) Object.defineProperty(HTMLElement.prototype, name, own)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  })

  function open(rect: Partial<DOMRect>, size: { w: number; h: number }) {
    const view = render(<Menu />)
    const root = view.container.firstElementChild as HTMLElement
    root.getBoundingClientRect = () =>
      ({
        x: rect.left ?? 0,
        y: rect.top ?? 0,
        top: rect.top ?? 0,
        left: rect.left ?? 0,
        height: rect.height ?? 40,
        width: rect.width ?? 100,
      }) as DOMRect
    Object.defineProperty(root, 'offsetWidth', { value: rect.width ?? 100 })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      value: size.h,
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      value: size.w,
    })
    fireEvent.click(view.container.querySelector('[aria-haspopup=listbox]')!)
    return view.container.querySelector<HTMLElement>('[data-select-box]')!
  }

  it('opens below the trigger when it fits the viewport, and keeps no stale bottom', () => {
    const box = open({ top: 100, left: 20 }, { w: 200, h: 100 })
    expect(box.style.top).toBe('144px')
    expect(box.style.bottom).toBe('')
    expect(box.style.left).toBe('20px')
  })

  it('opens above the trigger when it would leave the bottom of the viewport, and keeps no stale top', () => {
    const box = open(
      { top: window.innerHeight - 60, left: 20 },
      { w: 200, h: 300 },
    )
    expect(box.style.top).toBe('')
    expect(box.style.bottom).toBe('64px')
  })

  it('aligns to the right edge of the trigger when it would leave the right of the viewport', () => {
    const box = open(
      { top: 10, left: window.innerWidth - 50, width: 50 },
      { w: 200, h: 100 },
    )
    expect(box.style.left).toBe(`${window.innerWidth - 200}px`)
  })

  it('moves between the two sides as the window resizes', () => {
    const box = open({ top: 100, left: 20 }, { w: 200, h: 100 })
    expect(box.style.top).toBe('144px')

    const original = window.innerHeight
    window.innerHeight = 180
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    expect(box.style.top).toBe('')
    expect(box.style.bottom).toBe('84px')
    window.innerHeight = original
  })
})

describe('SelectContainer matchTriggerWidth', () => {
  it.each([
    [false, '', '20px', '144px', 'min-width-0-216px-'],
    [true, '80.5px', '60px', '134px', 'min-width-0-0-'],
  ])(
    'goes by the trigger in a select with more in it with %p',
    (matchTriggerWidth, width, left, top, least) => {
      const { container } = render(
        <Select
          containerProps={{ matchTriggerWidth }}
          options={[{ value: 'a' }]}
        >
          Pick
        </Select>,
      )
      const root = container.firstElementChild as HTMLElement
      const trigger = root.querySelector<HTMLElement>('[aria-haspopup]')!
      for (const [element, x, height, width] of [
        [root, 20, 40, 300],
        [trigger, 60, 30, 80.5],
      ] as const) {
        element.getBoundingClientRect = () =>
          ({ x, left: x, y: 100, top: 100, height, width }) as DOMRect
        Object.defineProperty(element, 'offsetWidth', {
          value: Math.round(width),
        })
      }
      fireEvent.click(trigger)
      const box = root.querySelector<HTMLElement>('[data-select-box]')!

      expect(box.style.width).toBe(width)
      expect(box.style.left).toBe(left)
      expect(box.style.top).toBe(top)
      expect(box.className).toContain(least)
    },
  )
})

describe('SelectTrigger asChild', () => {
  withFakeTimers()
  it('opens the select as the child handles its own click, and honors a prevented event', () => {
    const onClick = mock((e: MouseEvent<HTMLElement>) => e.type)
    const { container } = render(
      <Select>
        <SelectTrigger asChild>
          <button data-testid="child" onClick={onClick} type="button">
            Open
          </button>
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )

    fireEvent.click(container.querySelector('button')!)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()

    fireEvent.click(container.querySelector('button')!)
    gone()
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()

    const prevented = render(
      <Select>
        <SelectTrigger asChild>
          <button onClick={(e) => e.preventDefault()} type="button">
            Open
          </button>
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )
    fireEvent.click(prevented.container.querySelector('button')!)
    expect(
      prevented.container.querySelector('[role=listbox]'),
    ).not.toBeInTheDocument()
  })

  it('composes the key handler of the child and the one given to the trigger', () => {
    const childKey = mock()
    const triggerKey = mock()
    const { container } = render(
      <Select>
        <SelectTrigger asChild onKeyDown={triggerKey}>
          <button onKeyDown={childKey} type="button">
            Open
          </button>
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )

    fireEvent.keyDown(container.querySelector('button')!, { key: 'ArrowDown' })

    expect(childKey).toHaveBeenCalledTimes(1)
    expect(triggerKey).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
  })

  it('keeps the state attributes of the trigger and the label of the child', () => {
    const { container } = render(
      <Select>
        <SelectTrigger asChild className="from-trigger" id="trigger">
          <button
            aria-expanded="nope"
            aria-label="Choose"
            className="from-child"
            type="button"
          >
            Open
          </button>
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )
    const button = container.querySelector('button')!

    expect(button).toHaveAttribute('aria-label', 'Choose')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-haspopup', 'listbox')
    expect(button).toHaveAttribute('id', 'trigger')
    expect(button.className.split(' ')).toEqual(
      expect.arrayContaining(['from-trigger', 'from-child']),
    )
    expect(button.getAttribute('aria-controls')).toMatch(/-listbox$/)
  })

  it('hands the element to the ref of the child and the ref of the trigger', () => {
    const childRef = createRef<HTMLButtonElement>()
    const triggerRef = createRef<HTMLElement>()
    const { container, unmount } = render(
      <Select>
        <SelectTrigger ref={triggerRef} asChild>
          <button ref={childRef} type="button">
            Open
          </button>
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )
    const button = container.querySelector('button')

    expect(childRef.current).toBe(button)
    expect(triggerRef.current).toBe(button)
    unmount()
    expect(childRef.current).toBeNull()
    expect(triggerRef.current).toBeNull()
  })

  it('hands the button to the ref of the trigger', () => {
    const triggerRef = createRef<HTMLElement>()
    const onClick = mock()
    const { container } = render(
      <Select>
        <SelectTrigger ref={triggerRef} onClick={onClick}>
          Open
        </SelectTrigger>
        <SelectContainer>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )

    expect(triggerRef.current).toBe(container.querySelector('button'))
    fireEvent.click(container.querySelector('button')!)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
  })

  it('refuses a child that is not an element', () => {
    expect(() =>
      render(
        <Select>
          <SelectTrigger asChild>text</SelectTrigger>
        </Select>,
      ),
    ).toThrow('SelectTrigger with asChild requires a single element')
  })
})

describe('SelectOption onClick', () => {
  withFakeTimers()
  it('closes the list and returns focus to the trigger while the handler replaces the value update', () => {
    const onClick = mock()
    const onChange = mock()
    const { container } = render(
      <Select onChange={onChange} type="radio">
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer>
          <SelectOption onClick={onClick} value="a">
            A
          </SelectOption>
        </SelectContainer>
      </Select>,
    )
    const trigger = container.querySelector<HTMLElement>(
      '[aria-haspopup=listbox]',
    )!

    fireEvent.click(trigger)
    fireEvent.click(container.querySelector('[data-value=a]')!)

    expect(onClick).toHaveBeenCalledWith('a', expect.any(Object))
    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
    gone()
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(trigger)
  })

  it('closes the list on Enter as well', () => {
    const onClick = mock()
    const { container } = render(
      <Select>
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer>
          <SelectOption onClick={onClick} value="a">
            A
          </SelectOption>
        </SelectContainer>
      </Select>,
    )

    fireEvent.click(container.querySelector('[aria-haspopup=listbox]')!)
    fireEvent.keyDown(container.querySelector('[data-value=a]')!, {
      key: 'Enter',
    })

    expect(onClick).toHaveBeenCalledWith('a', undefined)
    gone()
    expect(container.querySelector('[role=listbox]')).not.toBeInTheDocument()
  })

  it('keeps a checkbox list open', () => {
    const onClick = mock()
    const { container } = render(
      <Select defaultOpen type="checkbox">
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer>
          <SelectOption onClick={onClick} value="a">
            A
          </SelectOption>
        </SelectContainer>
      </Select>,
    )

    fireEvent.click(container.querySelector('[data-value=a]')!)

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role=listbox]')).toBeInTheDocument()
  })
})

describe('A list in an option of a Select', () => {
  withFakeTimers()
  const Nested = (props: Partial<React.ComponentProps<typeof Select>>) => (
    <Select {...props} defaultOpen>
      <SelectTrigger>Pick</SelectTrigger>
      <SelectContainer>
        <SelectOption value="a">A</SelectOption>
        <Select type="radio">
          <SelectTrigger asChild>
            <SelectOption value="more">More</SelectOption>
          </SelectTrigger>
          <SelectContainer>
            <SelectOption value="x">X</SelectOption>
            <SelectOption value="y">Y</SelectOption>
          </SelectContainer>
        </Select>
        <SelectOption value="b">B</SelectOption>
      </SelectContainer>
    </Select>
  )
  const option = (container: HTMLElement, value: string) =>
    container.querySelector<HTMLElement>(`[data-value=${value}]`)
  const focused = () => document.activeElement?.getAttribute('data-value')

  it.each<[string, (element: HTMLElement) => void]>([
    ['a press', (element) => fireEvent.click(element)],
    ['Enter', (element) => fireEvent.keyDown(element, { key: 'Enter' })],
    ['Space', (element) => fireEvent.keyDown(element, { key: ' ' })],
    [
      'ArrowRight',
      (element) => fireEvent.keyDown(element, { key: 'ArrowRight' }),
    ],
  ])('opens by %s, and stays open', (_, open) => {
    const { container } = render(<Nested />)
    expect(option(container, 'x')).toBeNull()
    open(option(container, 'more')!)
    expect(option(container, 'more')).toHaveAttribute('aria-expanded', 'true')
    expect(option(container, 'x')).toBeInTheDocument()
    expect(focused()).toBe('x')
  })

  it('has keys of its own, apart from those of the list around it', () => {
    const { container } = render(<Nested />)
    const press = (key: string) => {
      fireEvent.keyDown(document.activeElement!, { key })
      return focused()
    }
    expect(focused()).toBe('a')
    expect(press('ArrowDown')).toBe('more')
    expect(press('ArrowDown')).toBe('b')
    expect(press('ArrowUp')).toBe('more')
    expect(press('ArrowRight')).toBe('x')
    expect(press('ArrowDown')).toBe('y')
    expect(press('ArrowDown')).toBe('x')
    expect(press('ArrowLeft')).toBe('more')
    gone()
    expect(option(container, 'x')).toBeNull()
    expect(press('ArrowLeft')).toBe('more')
    press('ArrowRight')
    expect(press('Escape')).toBe('more')
    gone()
    expect(option(container, 'x')).toBeNull()
    expect(option(container, 'a')).toBeInTheDocument()
  })

  it('closes with the option chosen in it, as does the list around it, which is not told', () => {
    const onChange = mock()
    const { container } = render(<Nested onChange={onChange} />)
    fireEvent.click(option(container, 'more')!)
    fireEvent.click(option(container, 'y')!)
    gone()
    expect(option(container, 'y')).toBeNull()
    expect(option(container, 'a')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('leaves an option to its key handler that prevents the event', () => {
    const onChange = mock()
    const { container } = render(
      <Select defaultOpen onChange={onChange}>
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer>
          <SelectOption onKeyDown={(event) => event.preventDefault()} value="a">
            A
          </SelectOption>
        </SelectContainer>
      </Select>,
    )
    fireEvent.keyDown(option(container, 'a')!, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
  })
})
