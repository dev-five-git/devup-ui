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
import { createRef, useState } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Dropdown, type DropdownProps } from '../index'

const FRUITS = [
  { disabled: true, label: 'Acai', value: 'acai' },
  { label: 'Apple', value: 'apple' },
  { label: 'Apricot', value: 'apricot' },
  { disabled: true, label: 'Avocado', value: 'avocado' },
  { label: 'Banana', value: 'banana' },
  { label: 'Blood orange', value: 'orange' },
  { disabled: true, value: 'cherry' },
]
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const field = () => screen.getByRole('combobox', { name: 'Fruit' })
const list = () => screen.queryByRole('listbox', { hidden: true })
const active = () =>
  document.getElementById(field().getAttribute('aria-activedescendant') ?? '')
    ?.textContent
const press = (...keys: (string | [string, object])[]) => {
  for (const key of keys) {
    const [name, more] = typeof key === 'string' ? [key, {}] : key
    fireEvent.keyDown(field(), { key: name, ...more })
  }
}

function Fruit(props: Partial<DropdownProps>) {
  return (
    <>
      <label htmlFor="fruit">Fruit</label>
      <Dropdown id="fruit" options={FRUITS} {...props} />
    </>
  )
}

/** Puts a field 50px tall at a height of a screen of 768px, with a list as tall as given */
function layOut(top: number, scrollHeight = 366) {
  spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, top, 300, 50),
  )
  const own = (['clientHeight', 'clientWidth', 'scrollHeight'] as const).map(
    (name) =>
      [
        name,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
      ] as const,
  )
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: Element) {
      return this.getAttribute('role') === 'listbox' ? 100 : 768
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 1024,
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get: () => scrollHeight,
  })
  return () => {
    for (const [name, descriptor] of own) {
      if (descriptor)
        Object.defineProperty(HTMLElement.prototype, name, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  }
}

describe('Dropdown', () => {
  it('shows a press only on what it changes', () => {
    const { rerender } = render(<Fruit defaultValue="apple" />)
    const pressed = (element: Element) =>
      element.className.includes('_c_active')

    expect(pressed(field())).toBe(true)
    fireEvent.click(field())
    // Its line is that of an open one
    expect(pressed(field())).toBe(false)
    expect(
      screen
        .getAllByRole('option')
        .filter(pressed)
        .map((option) => option.textContent),
    ).toEqual(['Apricot', 'Banana', 'Blood orange'])

    fireEvent.click(field())
    rerender(<Fruit defaultValue="apple" error />)
    expect(pressed(field())).toBe(false)
    rerender(<Fruit defaultValue="apple" disabled />)
    expect(pressed(field())).toBe(false)
  })

  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  it.each([
    ['nothing chosen', { placeholder: 'Choose one' }],
    ['an option chosen', { defaultValue: 'apple' }],
    ['a size', { height: 40, width: 60 }],
    ['nothing to do', { defaultValue: 'apple', disabled: true }],
    ['an error', { error: true, errorMessage: 'Choose a fruit' }],
  ])('renders with %s', (_, props) => {
    expect(render(<Fruit {...props} />).container).toMatchSnapshot()
  })

  it.each([
    ['its list', {}],
    ['a small one', { compact: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Fruit defaultValue="apple" {...props} />)
    fireEvent.click(field())
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('names its list and tells which option is chosen', () => {
    render(<Fruit defaultValue="apple" />)
    expect(field()).toHaveTextContent('Apple')
    expect(field()).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(field())
    expect(field()).toHaveFocus()
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(field()).toHaveAttribute('aria-controls', list()?.id)
    expect(screen.getByRole('listbox', { name: 'Fruit' })).toBe(list()!)
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(
      'Apple',
    )
    expect(screen.getByRole('option', { name: 'cherry' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  describe('by keys', () => {
    it.each<[string, (string | [string, object])[], string | undefined]>([
      ['ArrowDown', ['ArrowDown'], 'Apple'],
      ['ArrowUp', ['ArrowUp'], 'Apple'],
      ['Enter', ['Enter'], 'Apple'],
      ['Space', [' '], 'Apple'],
      ['End, past one that is disabled', ['End'], 'Blood orange'],
      ['Home, past one that is disabled', ['Home'], 'Apple'],
      [
        'down, past one that is disabled',
        ['Home', 'ArrowDown', 'ArrowDown'],
        'Banana',
      ],
      ['down at the end', ['End', 'ArrowDown'], 'Blood orange'],
      [
        'up, past one that is disabled',
        ['End', 'ArrowUp', 'ArrowUp'],
        'Apricot',
      ],
      ['up at the start', ['Home', 'ArrowUp'], 'Apple'],
      ['a page down', ['Home', 'PageDown'], 'Blood orange'],
      ['a page up', ['End', 'PageUp'], 'Apple'],
      ['a letter', ['b'], 'Banana'],
      ['a letter in capitals', ['B'], 'Banana'],
      ['a word', ['a', 'p', 'r'], 'Apricot'],
      ['a word of two', ['b', 'l', 'o', 'o', 'd', ' ', 'o'], 'Blood orange'],
      ['the same letter again', ['b', 'b'], 'Blood orange'],
      ['the same letter around the end', ['b', 'b', 'b'], 'Banana'],
      ['a letter of an option that is disabled', ['c'], 'Apple'],
      ['a letter no option has, where it was', ['End', 'x'], 'Blood orange'],
      ['a key with nothing to do', ['F2'], undefined],
      ['another one while open, where it was', ['End', 'F2'], 'Blood orange'],
      ['a shortcut', [['b', { metaKey: true }]], undefined],
      ['another shortcut', [['b', { ctrlKey: true }]], undefined],
      ['a page down while closed', ['PageDown'], undefined],
      ['Tab while closed', ['Tab'], undefined],
      ['Escape while closed', ['Escape'], undefined],
    ])('goes with %s', (_, keys, expected) => {
      render(<Fruit />)
      press(...keys)
      expect(active()).toBe(expected)
      expect(field()).toHaveAttribute(
        'aria-expanded',
        String(expected !== undefined),
      )
    })

    it('starts a word anew after a while', () => {
      render(<Fruit />)
      press('a')
      pass(500)
      press('b')
      expect(active()).toBe('Banana')
      pass(500)
      // A space chooses then, rather than go on with the word
      press(' ')
      expect(field()).toHaveTextContent('Banana')
    })

    it.each<[string, string | [string, object], boolean]>([
      ['Enter', 'Enter', true],
      ['Space', ' ', true],
      ['Alt and ArrowUp', ['ArrowUp', { altKey: true }], true],
      ['Tab, which goes on', 'Tab', true],
      ['Escape', 'Escape', false],
    ])('closes with %s', (_, key, chooses) => {
      const onChange = mock()
      render(<Fruit defaultValue="apple" onChange={onChange} />)
      press('ArrowDown', 'ArrowDown')
      const [name, more] = typeof key === 'string' ? [key, {}] : key

      // Tab alone does what it does by itself
      expect(fireEvent.keyDown(field(), { key: name, ...more })).toBe(
        name === 'Tab',
      )
      expect(field()).toHaveAttribute('aria-expanded', 'false')
      expect(onChange.mock.calls).toEqual(chooses ? [['apricot']] : [])
      expect(field()).toHaveTextContent(chooses ? 'Apricot' : 'Apple')
    })

    it('does nothing where there is nothing to choose', () => {
      const onChange = mock()
      render(
        <Fruit
          onChange={onChange}
          options={[{ disabled: true, value: 'only' }]}
        />,
      )
      press('ArrowDown', 'ArrowDown', 'Enter')
      expect(active()).toBeUndefined()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('does not press the button when Space is let go', () => {
      const onKeyUp = mock()
      render(<Fruit onKeyUp={onKeyUp} />)
      expect(fireEvent.keyUp(field(), { key: ' ' })).toBe(false)
      expect(fireEvent.keyUp(field(), { key: 'Enter' })).toBe(true)
      expect(onKeyUp).toHaveBeenCalledTimes(2)
    })
  })

  describe('by pointer', () => {
    it('opens and closes on a press, and stays while it goes', () => {
      render(<Fruit />)
      fireEvent.click(field())
      expect(list()).toBeInTheDocument()
      fireEvent.click(field())
      expect(field()).toHaveAttribute('aria-expanded', 'false')
      pass(149)
      expect(list()).toBeInTheDocument()
      pass(1)
      expect(list()).toBeNull()
    })

    it('chooses the option pressed, but no disabled one', () => {
      const onChange = mock()
      render(<Fruit onChange={onChange} />)
      fireEvent.click(field())
      const move = (name: string, more = {}) =>
        fireEvent.pointerMove(
          screen.getByRole('option', { name }),
          Object.assign({ movementX: 1, pointerType: 'mouse' }, more),
        )
      move('Banana')
      expect(active()).toBe('Banana')
      move('Acai')
      // The list scrolled under the mouse, or a finger touched it
      move('Apple', { movementX: 0 })
      move('Apple', { pointerType: 'touch' })
      expect(active()).toBe('Banana')
      fireEvent.click(screen.getByRole('option', { name: 'Acai' }))
      expect(field()).toHaveAttribute('aria-expanded', 'true')

      // Focus stays on the field
      const banana = screen.getByRole('option', { name: 'Banana' })
      expect(fireEvent.mouseDown(banana)).toBe(false)
      fireEvent.click(banana)
      expect(onChange.mock.calls).toEqual([['banana']])
      fireEvent.click(field())
      fireEvent.click(screen.getByRole('option', { name: 'Banana' }))
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('marks the option a finger chose while the list goes', () => {
      render(<Fruit defaultValue="apple" />)
      fireEvent.click(field())
      const marked = () => list()?.querySelector('[data-active]')?.textContent
      expect(marked()).toBe('Apple')
      fireEvent.click(screen.getByRole('option', { name: 'Banana' }))
      expect(field()).toHaveAttribute('aria-expanded', 'false')
      expect(marked()).toBe('Banana')
    })

    it('closes without a choice when focus leaves', () => {
      const onChange = mock()
      const onBlur = mock()
      render(<Fruit onBlur={onBlur} onChange={onChange} />)
      press('ArrowDown')
      fireEvent.blur(field())
      expect(field()).toHaveAttribute('aria-expanded', 'false')
      expect(onChange).not.toHaveBeenCalled()
      expect(onBlur).toHaveBeenCalledTimes(1)
    })

    it('leaves a press and a key to a handler that takes them', () => {
      const take = (event: { preventDefault: () => void }) =>
        event.preventDefault()
      render(<Fruit onClick={take} onKeyDown={take} />)
      fireEvent.click(field())
      press('ArrowDown')
      expect(list()).toBeNull()
    })
  })

  it('closes when it is disabled, and stays closed', () => {
    const { rerender } = render(<Fruit />)
    fireEvent.click(field())
    rerender(<Fruit disabled />)
    expect(field()).toBeDisabled()
    rerender(<Fruit />)
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('leaves its value to an owner', () => {
    function Owner() {
      const [value, setValue] = useState('banana')
      return (
        <Fruit
          onChange={(next) => next !== 'apple' && setValue(next)}
          value={value}
        />
      )
    }
    render(<Owner />)
    press('Home', 'Enter')
    expect(field()).toHaveTextContent('Banana')
    press('End', 'Enter')
    expect(field()).toHaveTextContent('Blood orange')
  })

  describe('in a form', () => {
    const form = () => document.querySelector('form')!
    const sent = () => Object.fromEntries(new FormData(form()).entries())
    const native = () => form().querySelector('select')!

    it('sends its value, asks for one and takes one the browser fills in', () => {
      const onChange = mock()
      render(
        <form>
          <Fruit name="fruit" onChange={onChange} required />
        </form>,
      )
      expect(sent()).toEqual({ fruit: '' })
      expect(form().checkValidity()).toBe(false)
      expect(field()).toHaveAttribute('aria-required', 'true')
      // The browser moves focus to what it asks for
      native().focus()
      expect(field()).toHaveFocus()

      fireEvent.change(native(), { target: { value: 'banana' } })
      expect(onChange.mock.calls).toEqual([['banana']])
      expect(field()).toHaveTextContent('Banana')
      expect(sent()).toEqual({ fruit: 'banana' })
      expect(form().checkValidity()).toBe(true)
    })

    it.each([
      ['its first value', { defaultValue: 'apple' }, 'Apple', 'apple'],
      ['nothing', { placeholder: 'Choose one' }, 'Choose one', ''],
      ['the value of its owner', { value: 'banana' }, 'Banana', 'banana'],
    ])('goes back to %s with the form', (_, props, text, value) => {
      render(
        <form>
          <Fruit name="fruit" {...props} />
        </form>,
      )
      press('End', 'Enter')
      act(() => form().reset())
      pass(1)
      expect(field()).toHaveTextContent(text)
      expect(native().value).toBe(value)
    })

    it('is not sent while it is disabled', () => {
      render(
        <form>
          <Fruit defaultValue="apple" disabled name="fruit" />
        </form>,
      )
      expect(native()).toBeDisabled()
    })
  })

  it.each([
    ['down where there is room', 100, 366, 'bottom', '606px'],
    ['down, as tall as the room', 550, 155, 'bottom', '156px'],
    ['up where there is more room', 600, 366, 'top', '588px'],
  ])('opens %s', (_, top, scrollHeight, side, room) => {
    const restore = layOut(top, scrollHeight)
    try {
      render(<Fruit />)
      fireEvent.click(field())
      expect(list()).toHaveAttribute('data-side', side)
      expect(list()?.style.getPropertyValue('--dropdownRoom')).toBe(room)
    } finally {
      restore()
    }
  })

  describe('in a card that cuts it off', () => {
    const showPopover = mock()
    const own = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'showPopover',
    )
    let restore = () => {}
    let field = new DOMRect()
    beforeEach(() => {
      showPopover.mockClear()
      restore = layOut(0)
      Object.assign(HTMLElement.prototype, { showPopover })
      field = new DOMRect(20, 320, 300, 50)
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          return this.tagName === 'SECTION'
            ? new DOMRect(0, 300, 340, 90)
            : field
        },
      )
    })
    afterEach(() => {
      restore()
      if (own) Object.defineProperty(HTMLElement.prototype, 'showPopover', own)
      else Reflect.deleteProperty(HTMLElement.prototype, 'showPopover')
    })
    const Card = (props: Partial<DropdownProps>) => (
      <section style={{ overflowY: 'hidden' }}>
        <Fruit {...props} />
      </section>
    )

    it('goes above everything, where the field is', () => {
      render(<Card />)
      fireEvent.click(screen.getByRole('combobox'))
      expect(showPopover).toHaveBeenCalledTimes(1)
      expect(list()).toHaveAttribute('popover', 'manual')
      expect(list()?.style).toMatchObject({
        left: '20px',
        position: 'fixed',
        top: '374px',
        width: '300px',
      })
      expect(list()?.style.getPropertyValue('--dropdownRoom')).toBe('386px')
    })

    it('lines a list wider than its field up with the end of it', () => {
      field = new DOMRect(200, 320, 60, 40)
      render(<Card compact />)
      fireEvent.click(screen.getByRole('combobox'))
      expect(list()?.style).toMatchObject({
        left: 'auto',
        minWidth: '70px',
        right: `${document.documentElement.clientWidth - 260}px`,
        top: '364px',
      })
    })

    it('opens up at the bottom of the screen', () => {
      field = new DOMRect(20, 700, 300, 50)
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          return this.tagName === 'SECTION'
            ? new DOMRect(0, 690, 340, 70)
            : field
        },
      )
      render(<Card />)
      fireEvent.click(screen.getByRole('combobox'))
      expect(list()).toHaveAttribute('data-side', 'top')
      expect(list()?.style.bottom).toBe('72px')
    })

    it('follows the field, and closes when the card hides it', () => {
      render(<Card />)
      fireEvent.click(screen.getByRole('combobox'))
      field = new DOMRect(20, 310, 300, 50)
      fireEvent.scroll(list()!)
      expect(list()?.style.top).toBe('374px')
      fireEvent.scroll(document)
      expect(list()?.style.top).toBe('364px')

      field = new DOMRect(20, 400, 300, 50)
      fireEvent.scroll(document)
      expect(screen.getByRole('combobox')).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })
  })

  it('stays where it is as the page scrolls', () => {
    const restore = layOut(100)
    try {
      render(<Fruit />)
      fireEvent.click(field())
      fireEvent.scroll(document)
      expect(list()).not.toHaveAttribute('popover')
      expect(list()?.style.position).toBe('')
    } finally {
      restore()
    }
  })

  it('scrolls its list to the option moved to', () => {
    const restore = layOut(100)
    const own = ['offsetTop', 'offsetHeight'].map(
      (name) =>
        [
          name,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
        ] as const,
    )
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        return [...(this.parentElement?.children ?? [])].indexOf(this) * 50
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => 50,
    })
    try {
      render(<Fruit />)
      const scrolls = (key: string, top: number) => {
        press(key)
        expect(list()?.scrollTop).toBe(top)
      }
      // It opens at Blood orange, from 250px to 300px, a quarter of an option over
      // the middle of its 100px
      scrolls('End', 237.5)
      // Then half of the next option shows beside the one moved to
      scrolls('ArrowUp', 175)
      scrolls('ArrowUp', 75)
      scrolls('Home', 25)
      scrolls('ArrowDown', 75)

      // The mouse does not move what it is on
      fireEvent.pointerMove(
        screen.getByRole('option', { name: 'Blood orange' }),
        Object.assign({ movementX: 1, pointerType: 'mouse' }),
      )
      expect(active()).toBe('Blood orange')
      expect(list()?.scrollTop).toBe(75)
      scrolls('ArrowUp', 175)
    } finally {
      restore()
      for (const [name, descriptor] of own) {
        if (descriptor)
          Object.defineProperty(HTMLElement.prototype, name, descriptor)
        else Reflect.deleteProperty(HTMLElement.prototype, name)
      }
    }
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLButtonElement>()
    const colors = {
      border: 'gray',
      error: 'red',
      inputBackground: 'ivory',
      inputDisabledBackground: 'silver',
      inputDisabledText: 'tan',
      inputPlaceholder: 'pink',
      primary: 'blue',
      primaryBackground: 'navy',
      primaryFocus: 'teal',
      text: 'black',
    }
    const { container } = render(
      <Fruit
        ref={ref}
        aria-describedby="hint"
        className="own"
        classNames={{
          container: 'container',
          errorMessage: 'message',
          list: 'list',
          option: 'option',
        }}
        colors={colors}
        data-testid="field"
        error
        errorMessage="Choose a fruit"
      />,
    )
    fireEvent.click(field())

    expect(ref.current).toBe(field() as HTMLButtonElement)
    expect(field()).toHaveClass('own')
    expect(field()).toHaveAttribute('data-testid', 'field')
    expect(field()).toHaveAttribute('aria-describedby', 'hint fruit-error')
    expect(field()).toBeInvalid()
    expect(screen.getByRole('alert')).toHaveClass('message')
    expect(list()).toHaveClass('list')
    expect(container.querySelectorAll('.option')).toHaveLength(FRUITS.length)
    const style = container.querySelector('.container')?.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
