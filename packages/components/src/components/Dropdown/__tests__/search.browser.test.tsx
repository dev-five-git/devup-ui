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

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Dropdown, type DropdownProps } from '../index'

const CITIES = [
  { disabled: true, label: 'Pyongyang', value: 'fnj' },
  { keywords: ['Korea'], label: 'Seoul', value: 'sel' },
  { keywords: ['Japan'], label: 'Tokyo', value: 'tyo' },
  { keywords: ['Japan'], label: 'Osaka', value: 'osa' },
  { value: 'Oslo' },
]
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const field = () => screen.getByRole('combobox', { name: 'City' })
const search = () =>
  screen.getByRole<HTMLInputElement>('combobox', { name: 'Search' })
const isOpen = () => field().getAttribute('aria-expanded') === 'true'
const options = () =>
  screen.queryAllByRole('option').map((option) => option.textContent)
const active = () =>
  document.getElementById(search().getAttribute('aria-activedescendant') ?? '')
    ?.textContent
const type = (value: string) =>
  fireEvent.change(search(), { target: { value } })
const press = (key: string, more = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...more })
const status = () => screen.getByRole('status').textContent

function City(props: Partial<DropdownProps>) {
  return (
    <>
      <Dropdown
        aria-label="City"
        defaultValue="sel"
        options={CITIES}
        searchable
        {...props}
      />
      <input aria-label="Next" />
    </>
  )
}
const open = (props: Partial<DropdownProps> = {}) => {
  const onChange = mock()
  const view = render(<City onChange={onChange} {...props} />)
  fireEvent.click(field())
  return { ...view, onChange }
}

describe('Dropdown with a search', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  it('renders its list', () => {
    const { container } = open({ id: 'city' })
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('has its text as large as that of the field', () => {
    open({ style: { fontSize: '15px' } })
    const popup = search().closest<HTMLElement>('[data-side]')!
    expect(popup.style.getPropertyValue('--dropdownText')).toBe('15px')
  })

  it('has the cursor of text over what is typed in', () => {
    open()
    // Of its own: the reset has a pointer over all that has `aria-controls`
    expect(search()).toHaveAttribute('aria-controls')
    expect(search().className).toMatch(/(?:^| )cursor-0-text-/)
  })

  it('opens at the option chosen, with the focus where it is typed', () => {
    open()
    expect(search()).toHaveFocus()
    expect(search().value).toBe('')
    expect(active()).toBe('Seoul')
    expect(options()).toHaveLength(5)
    expect(screen.getByRole('listbox', { name: 'City' })).toBeInTheDocument()
    expect(status()).toBe('')
  })

  it('leaves what is found, by other words as well, and chooses the first', () => {
    const { onChange } = open()
    type('japan')
    expect(options()).toEqual(['Tokyo', 'Osaka'])
    expect(active()).toBe('Tokyo')
    expect(status()).toBe('2 options')
    type('os')
    expect(options()).toEqual(['Osaka', 'Oslo'])
    type('osl')
    expect(status()).toBe('1 option')
    type('OS')
    press('ArrowDown')
    expect(active()).toBe('Oslo')
    expect(search()).toHaveFocus()
    // It would send a form
    expect(press('Enter')).toBe(false)
    expect(isOpen()).toBe(false)
    expect(onChange.mock.calls).toEqual([['Oslo']])
    expect(field()).toHaveFocus()
    pass(150)
    fireEvent.click(field())
    expect(search().value).toBe('')
    expect(options()).toHaveLength(5)
    expect(active()).toBe('Oslo')
  })

  it('tells that there is none, and keeps the value', () => {
    const { onChange } = open()
    type('Paris')
    expect(options()).toEqual([])
    expect(status()).toBe('No options found')
    expect(active()).toBeUndefined()
    expect(press('Enter')).toBe(false)
    expect(isOpen()).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(search().value).toBe('')
    expect(active()).toBe('Seoul')
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
    type('Paris')
    press('Tab')
    expect(isOpen()).toBe(false)
    type('Pyong')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not choose one that is disabled', () => {
    const { onChange } = open()
    type('pyong')
    expect(options()).toEqual(['Pyongyang'])
    expect(active()).toBeUndefined()
    press('Enter')
    expect(isOpen()).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
  })

  it.each<[string, () => void, string | undefined]>([
    ['at once', () => {}, undefined],
    ['after a word', () => type('osa'), 'osa'],
    ['after a word that is gone', () => (type('osa'), type(' ')), undefined],
    ['after a move', () => press('ArrowDown'), 'tyo'],
  ])('goes on with Tab %s', (_, act_, value) => {
    const { onChange } = open()
    act_()
    // The browser goes on from the field
    expect(press('Tab')).toBe(true)
    expect(isOpen()).toBe(false)
    expect(field()).toHaveFocus()
    expect(search()).toHaveAttribute('tabindex', '-1')
    expect(onChange.mock.calls).toEqual(value ? [[value]] : [])
  })

  it.each(['a', ' ', 'Home', 'End', 'ArrowLeft', 'Backspace'])(
    'leaves "%s" to what is typed in',
    (key) => {
      open()
      expect(press(key)).toBe(true)
      expect(active()).toBe('Seoul')
      expect(isOpen()).toBe(true)
    },
  )

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    'does not choose with the Enter that ends a syllable: %p',
    (how) => {
      const { onChange } = open()
      type('osa')
      expect(press('Enter', how)).toBe(true)
      expect(isOpen()).toBe(true)
      expect(onChange).not.toHaveBeenCalled()
    },
  )

  it('closes on Escape without a choice', () => {
    const { onChange } = open()
    type('osa')
    // A dialog around it stays
    expect(press('Escape')).toBe(false)
    expect(isOpen()).toBe(false)
    expect(field()).toHaveFocus()
    expect(onChange).not.toHaveBeenCalled()
  })

  it.each([
    ['ArrowDown', false, 'Seoul'],
    [' ', false, 'Seoul'],
    ['Enter', false, 'Seoul'],
    ['End', false, 'Oslo'],
    // The browser types it into the search
    ['o', true, 'Seoul'],
    ['ㅅ', true, 'Seoul'],
  ])('opens on "%s"', (key, typed, at) => {
    render(<City />)
    act(() => field().focus())
    expect(press(key)).toBe(typed)
    expect(isOpen()).toBe(true)
    expect(search()).toHaveFocus()
    expect(active()).toBe(at)
  })

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    'does not open on a shortcut: %p',
    (keys) => {
      render(<City />)
      act(() => field().focus())
      expect(press('a', keys)).toBe(true)
      expect(isOpen()).toBe(false)
    },
  )

  describe('by a finger', () => {
    const tap = (element: Element) => {
      fireEvent.pointerDown(element, { pointerType: 'touch' })
      fireEvent.pointerUp(element, { pointerType: 'touch' })
      fireEvent.click(element)
    }

    it('waits for a press on it, and stays as its keyboard is put away', () => {
      const onBlur = mock()
      render(<City onBlur={onBlur} />)
      tap(field())
      expect(isOpen()).toBe(true)
      expect(field()).toHaveFocus()
      act(() => search().focus())
      type('osa')
      act(() => search().blur())
      expect(isOpen()).toBe(true)
      expect(onBlur).not.toHaveBeenCalled()
      tap(screen.getByRole('option', { name: 'Osaka' }))
      expect(field()).toHaveTextContent('Osaka')
      expect(field()).toHaveFocus()
    })

    it('closes on a press outside, and not as the page scrolls', () => {
      render(<City />)
      tap(field())
      fireEvent.pointerDown(document.body, { pointerType: 'touch' })
      fireEvent.pointerCancel(document.body, { pointerType: 'touch' })
      expect(isOpen()).toBe(true)
      tap(screen.getByLabelText('Next'))
      expect(isOpen()).toBe(false)
    })

    it('types a key of a keyboard that is there', () => {
      render(<City />)
      tap(field())
      expect(press('o')).toBe(true)
      expect(search()).toHaveFocus()
    })
  })

  it('closes as the focus goes on, and tells of it once', () => {
    const onBlur = mock()
    open({ onBlur })
    expect(onBlur).not.toHaveBeenCalled()
    const next = screen.getByLabelText('Next')
    act(() => next.focus())
    expect(isOpen()).toBe(false)
    expect(next).toHaveFocus()
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('does not lose the focus to a press on nothing', () => {
    const onBlur = mock()
    open({ onBlur })
    act(() => search().blur())
    expect(isOpen()).toBe(false)
    expect(field()).toHaveFocus()
    expect(onBlur).not.toHaveBeenCalled()
    act(() => field().blur())
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('is closed by a press on its field, which takes no focus before', () => {
    const onMouseDown = mock()
    const onPointerDown = mock()
    render(<City onMouseDown={onMouseDown} onPointerDown={onPointerDown} />)
    expect(fireEvent.mouseDown(field())).toBe(true)
    fireEvent.click(field())
    fireEvent.pointerDown(field(), { pointerType: 'mouse' })
    expect(fireEvent.mouseDown(field())).toBe(false)
    expect(fireEvent.mouseDown(screen.getByRole('listbox'))).toBe(false)
    expect(fireEvent.mouseDown(search())).toBe(true)
    fireEvent.click(field())
    expect(isOpen()).toBe(false)
    expect(onMouseDown).toHaveBeenCalledTimes(2)
    expect(onPointerDown).toHaveBeenCalledTimes(1)
  })

  it('takes words', () => {
    open({
      labels: {
        clear: '지우기',
        empty: '찾는 항목이 없습니다',
        results: (count) => `${count}개`,
      },
    })
    type('japan')
    expect(status()).toBe('2개')
    expect(screen.getByRole('button', { name: '지우기' })).toBeInTheDocument()
    type('Paris')
    expect(status()).toBe('찾는 항목이 없습니다')
  })

  describe('on a screen', () => {
    const own = Object.getOwnPropertyDescriptor(window, 'visualViewport')
    const restore: (() => void)[] = []
    /** A screen of 768px with a field 40px tall at a height, and a popup of 264px, whose list has 700px in 224px */
    const layOut = (top: number, viewport?: object) => {
      const rect = spyOn(
        HTMLElement.prototype,
        'getBoundingClientRect',
      ).mockImplementation(function (this: HTMLElement) {
        return this.dataset.testid === 'card'
          ? new DOMRect(0, 90, 1024, 60)
          : new DOMRect(900, top, 88, 40)
      })
      const sizes: Record<string, (element: Element) => number> = {
        clientHeight: (e) => (e.getAttribute('role') === 'listbox' ? 224 : 768),
        clientWidth: () => 1024,
        offsetHeight: () => 264,
        offsetWidth: () => 200,
        scrollHeight: () => 700,
      }
      for (const [name, get] of Object.entries(sizes)) {
        const before = Object.getOwnPropertyDescriptor(
          HTMLElement.prototype,
          name,
        )
        Object.defineProperty(HTMLElement.prototype, name, {
          configurable: true,
          get(this: Element) {
            return get(this)
          },
        })
        restore.push(() => {
          if (before) Object.defineProperty(HTMLElement.prototype, name, before)
          else Reflect.deleteProperty(HTMLElement.prototype, name)
        })
      }
      const seen = Object.assign(new EventTarget(), {
        height: 768,
        offsetTop: 0,
        pageTop: 0,
        scale: 1,
        ...viewport,
      })
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: seen,
      })
      restore.push(() => rect.mockRestore())
      return seen
    }
    const popup = () => document.querySelector<HTMLElement>('[data-side]')!
    const room = () => popup().style.getPropertyValue('--dropdownRoom')
    afterEach(() => {
      for (const undo of restore.splice(0)) undo()
      if (own) Object.defineProperty(window, 'visualViewport', own)
      else Reflect.deleteProperty(window, 'visualViewport')
    })

    it('stays as tall above its field with fewer options, and on its side', () => {
      layOut(600)
      open()
      expect(popup().dataset.side).toBe('top')
      expect(popup().style.height).toBe('316px')
      type('osa')
      act(() => void window.dispatchEvent(new Event('resize')))
      expect(popup().dataset.side).toBe('top')
      expect(popup().style.height).toBe('316px')
    })

    it('leaves the height to its options below its field', () => {
      layOut(100)
      open()
      expect(popup().dataset.side).toBe('bottom')
      expect(popup().style.height).toBe('')
      // It would go past the right of the screen
      expect(popup().style.getPropertyValue('--dropdownShift')).toBe('84')
    })

    it('has less room over the keyboard of a phone, and goes up without any', () => {
      const viewport = layOut(300)
      open()
      expect(room()).toBe('416px')
      const shows = (height: number, pageTop = 0, scale = 1) => {
        Object.assign(viewport, { height, pageTop, scale })
        act(() => void viewport.dispatchEvent(new Event('resize')))
      }
      shows(500)
      expect([popup().dataset.side, room()]).toEqual(['bottom', '148px'])
      // The page is moved up
      Object.assign(viewport, { pageTop: 60 })
      act(() => void viewport.dispatchEvent(new Event('scroll')))
      expect([popup().dataset.side, room()]).toEqual(['bottom', '208px'])
      shows(400)
      expect([popup().dataset.side, room()]).toEqual(['top', '288px'])
      // It does not go back and forth
      shows(500)
      expect([popup().dataset.side, room()]).toEqual(['top', '288px'])
      // A page that is zoomed in on
      shows(300, 0, 2)
      expect(room()).toBe('288px')
    })

    it('is lifted over a keyboard that covers its field too', () => {
      const viewport = layOut(700)
      open()
      const lift = () => popup().style.getPropertyValue('--dropdownLift')
      expect([popup().dataset.side, room(), lift()]).toEqual([
        'top',
        '688px',
        '0',
      ])
      Object.assign(viewport, { height: 400, pageTop: 160 })
      act(() => void viewport.dispatchEvent(new Event('resize')))
      // Up to 8px over the keyboard, which is at 560px, and 8px below the top of what is seen
      expect([popup().dataset.side, room(), lift()]).toEqual([
        'top',
        '384px',
        '144',
      ])
    })

    it('goes above everything in a card that cuts it off', () => {
      const viewport = layOut(100)
      render(
        <div
          data-testid="card"
          style={{ overflowX: 'hidden', overflowY: 'hidden' }}
        >
          <City compact />
        </div>,
      )
      fireEvent.click(field())
      expect(popup().popover).toBe('manual')
      expect(popup().style.left).toBe('816px')
      expect(popup().style.width).toBe('200px')
      expect(popup().style.top).toBe('144px')
      // iOS moves the page under its keyboard, and what is fixed with it
      Object.assign(viewport, { height: 500, offsetTop: 40 })
      act(() => void viewport.dispatchEvent(new Event('resize')))
      expect(popup().style.top).toBe('184px')
      expect(search()).toHaveFocus()
    })
  })
})
