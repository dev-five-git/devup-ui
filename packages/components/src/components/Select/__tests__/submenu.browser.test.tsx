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
import { act, fireEvent, render } from 'bun-test-env-dom'

import { pageFont } from '../../../utils/pageFont'
import { Select, SelectContainer, SelectOption, SelectTrigger } from '../index'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
/** In a `describe` alone: tests of other files may run in the same place, some of them by the clock */
const withFakeTimers = () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })
}

type SelectProps = Partial<React.ComponentProps<typeof Select>>

function Nested({ inner, ...props }: SelectProps & { inner?: SelectProps }) {
  return (
    <Select defaultOpen {...props}>
      <SelectTrigger>Pick</SelectTrigger>
      <SelectContainer>
        <SelectOption value="a">A</SelectOption>
        <Select {...inner}>
          <SelectTrigger asChild>
            <SelectOption>More</SelectOption>
          </SelectTrigger>
          <SelectContainer>
            <SelectOption value="x">X</SelectOption>
            <SelectOption value="y">Y</SelectOption>
          </SelectContainer>
        </Select>
      </SelectContainer>
    </Select>
  )
}

const boxes = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('[data-select-box]'),
]
const more = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[role=option][aria-haspopup=listbox]')!
const option = (container: HTMLElement, value: string) =>
  container.querySelector<HTMLElement>(`[data-value=${value}]`)

describe('Where the list of an option opens', () => {
  withFakeTimers()
  const names = [
    'offsetWidth',
    'offsetHeight',
    'getBoundingClientRect',
  ] as const
  const own = Object.getOwnPropertyDescriptors(HTMLElement.prototype)
  const width = window.innerWidth
  const height = window.innerHeight
  /** Where the option is, which is 212px wide in a list of 232px */
  let at = { left: 0, top: 0 }

  beforeEach(() => {
    const values = [
      232,
      152,
      () =>
        ({
          x: at.left,
          y: at.top,
          left: at.left,
          top: at.top,
          width: 212,
          height: 40,
        }) as DOMRect,
    ]
    names.forEach((name, index) =>
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        value: values[index],
      }),
    )
  })
  // Sizes left on every element would lay out the tests that run after these
  afterEach(() => {
    for (const name of names) {
      if (own[name])
        Object.defineProperty(HTMLElement.prototype, name, own[name])
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
    window.innerWidth = width
    window.innerHeight = height
  })

  function open(from: typeof at, size: [number, number]) {
    at = from
    ;[window.innerWidth, window.innerHeight] = size
    const { container } = render(<Nested />)
    fireEvent.click(more(container))
    return { container, box: boxes(container)[1] }
  }

  it.each<[string, typeof at, [number, number], string, string]>([
    ['on the right', { left: 30, top: 100 }, [1000, 800], '250px', '96px'],
    [
      'on the left without room there',
      { left: 700, top: 100 },
      [1000, 800],
      '460px',
      '96px',
    ],
    [
      'higher near the bottom of the screen',
      { left: 30, top: 700 },
      [1000, 800],
      '250px',
      '638px',
    ],
    [
      'at the top of a screen as low as it is',
      { left: 30, top: 100 },
      [1000, 120],
      '250px',
      '10px',
    ],
  ])('is %s', (_, from, size, left, top) => {
    const { container, box } = open(from, size)
    expect([box.style.left, box.style.top]).toEqual([left, top])
    expect(boxes(container)[0].style.visibility).toBe('')
    expect(container.querySelector('[aria-label="Back, More"]')).toBeNull()
  })

  it('is in place of the list around it where neither side has room, with a way back', () => {
    const { container, box } = open({ left: 30, top: 100 }, [390, 800])
    const [around] = boxes(container)
    expect(around.style.visibility).toBe('hidden')
    expect(box.style.visibility).toBe('visible')
    expect([box.style.left, box.style.top, box.style.bottom]).toEqual([
      around.style.left,
      around.style.top,
      around.style.bottom,
    ])
    expect(box.style.minWidth).toBe('232px')

    const back = container.querySelector<HTMLElement>(
      '[aria-label="Back, More"]',
    )!
    expect(back).toHaveClass(pageFont)
    // A list has nothing but options
    expect(box).toContainElement(back)
    expect(box.querySelector('[role=listbox]')).not.toContainElement(back)
    fireEvent.click(back)
    expect(boxes(container)).toEqual([around])
    expect(around.style.visibility).toBe('')
    expect(document.activeElement).toBe(more(container))
  })

  it('goes with the list under it, which stays hidden, by a press outside of both', () => {
    const { container, box } = open({ left: 30, top: 100 }, [390, 800])
    const [around] = boxes(container)
    expect(box).toHaveAttribute('data-still')
    fireEvent.click(document.body)
    pass(149)
    expect(boxes(container)).toEqual([around, box])
    expect(around.style.visibility).toBe('hidden')
    pass(1)
    expect(boxes(container)).toHaveLength(0)
  })

  it('moves beside its option as the window has room for it', () => {
    const { container, box } = open({ left: 30, top: 100 }, [390, 800])
    window.innerWidth = 1000
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(box.style.left).toBe('250px')
    expect(box.style.minWidth).toBe('')
    expect(boxes(container)[0].style.visibility).toBe('')
    expect(container.querySelector('[aria-label="Back, More"]')).toBeNull()
  })
})

describe('Choosing in the list of an option', () => {
  withFakeTimers()
  it.each<[string, SelectProps, SelectProps, number]>([
    ['a menu in a menu', {}, {}, 0],
    ['one of several in a menu', {}, { type: 'radio' }, 0],
    ['one in a list of several', { type: 'checkbox' }, { type: 'radio' }, 1],
    ['several in a menu', {}, { type: 'checkbox' }, 2],
  ])('%s leaves as many lists open as it has to', (_, props, inner, left) => {
    const onChange = mock()
    const { container } = render(
      <Nested {...props} inner={{ ...inner, onChange }} />,
    )
    fireEvent.click(more(container))
    fireEvent.click(option(container, 'x')!)
    expect(onChange).toHaveBeenCalledWith('x')
    pass(150)
    expect(boxes(container)).toHaveLength(left)
    expect(document.activeElement).toBe(
      [
        container.querySelector<HTMLElement>('button[aria-haspopup=listbox]'),
        more(container),
        option(container, 'x'),
      ][left],
    )
  })
})

describe('Focus that leaves', () => {
  withFakeTimers()
  const Confirmed = () => (
    <>
      <Select defaultOpen type="checkbox">
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer confirmButtonText="Done" showConfirmButton>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>
      <button type="button">Next</button>
    </>
  )

  it('closes the list as it goes on to something else, and not within it', () => {
    const { container, getByText } = render(<Confirmed />)
    act(() => getByText('Done').focus())
    expect(boxes(container)).toHaveLength(1)
    act(() => getByText('Next').focus())
    pass(150)
    expect(boxes(container)).toHaveLength(0)
    expect(document.activeElement).toBe(getByText('Next'))
  })

  it('stays with the page as it goes nowhere', () => {
    const { container } = render(<Confirmed />)
    act(() => (document.activeElement as HTMLElement).blur())
    expect(boxes(container)).toHaveLength(1)
  })

  it('goes back to the trigger by the confirm button, which is no part of the list', () => {
    const { container, getByText } = render(<Confirmed />)
    expect(getByText('Done').closest('[role=listbox]')).toBeNull()
    fireEvent.click(getByText('Done'))
    pass(150)
    expect(boxes(container)).toHaveLength(0)
    expect(document.activeElement).toBe(getByText('Pick').closest('button'))
  })
})

describe('What a list hands on', () => {
  withFakeTimers()
  it('names the list, and gives the rest to the box around it', () => {
    const onBlur = mock()
    const onKeyDown = mock((e: React.KeyboardEvent) => e.preventDefault())
    const { container, getByRole } = render(
      <Select defaultOpen>
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer
          aria-label="Files"
          className="mine"
          onBlur={onBlur}
          onKeyDown={onKeyDown}
        >
          <SelectOption value="a">A</SelectOption>
          <SelectOption value="b">B</SelectOption>
        </SelectContainer>
      </Select>,
    )
    expect(getByRole('listbox')).toHaveAttribute('aria-label', 'Files')
    expect(getByRole('listbox')).not.toHaveAttribute('aria-labelledby')
    expect(boxes(container)[0]).toHaveClass('mine')
    const focused = document.activeElement!
    fireEvent.keyDown(focused, { key: 'ArrowDown' })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(focused)
    act(() => (focused as HTMLElement).blur())
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['of the design', undefined, true],
    ['of the select', 'body', false],
  ])('has the text %s', (_, typography, sized) => {
    const { container } = render(
      <Nested typography={typography as SelectProps['typography']} />,
    )
    fireEvent.click(more(container))
    // One in the other has it as well
    for (const box of boxes(container))
      expect(box.className.includes('font-size')).toBe(sized)
  })

  it('has an arrow in an option that opens a list, and no box to check', () => {
    const { container } = render(
      <Nested inner={{ type: 'checkbox' }} type="checkbox" />,
    )
    expect(more(container).querySelectorAll('svg')).toHaveLength(1)
    expect(more(container).children).toHaveLength(1)
    expect(option(container, 'a')!.querySelector('svg')).toBeNull()
    expect(option(container, 'a')!.children).toHaveLength(1)
  })
})

describe('How a list comes and goes', () => {
  withFakeTimers()
  it.each([
    [false, 149],
    [true, 0],
  ])('fades, with reduced motion %p', (reduced, until) => {
    spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: reduced, media: query }) as MediaQueryList,
    )
    const { container } = render(<Nested />)
    const [box] = boxes(container)
    expect(box.className).toContain('_d_2s')
    fireEvent.click(document.body)
    expect(box.className).toContain('_d_15s')
    if (until) {
      pass(until)
      expect(boxes(container)).toEqual([box])
    }
    pass(reduced ? 0 : 1)
    expect(boxes(container)).toHaveLength(0)
  })

  it('marks the option a list is open from, and fades that list alone', () => {
    const { container } = render(<Nested />)
    fireEvent.click(more(container))
    expect(more(container)).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(more(container))
    expect(more(container)).toHaveAttribute('aria-expanded', 'false')
    const [around, box] = boxes(container)
    expect(around.className).toContain('_d_2s')
    expect(box.className).toContain('_d_15s')
    expect(box).not.toHaveAttribute('data-still')
    pass(150)
    expect(boxes(container)).toEqual([around])
  })

  it('fades both as one, and starts over as it opens on its way out', () => {
    const { container, getByText } = render(<Nested />)
    fireEvent.click(more(container))
    fireEvent.click(option(container, 'x')!)
    const [around, box] = boxes(container)
    expect(around.className).toContain('_d_15s')
    expect(box).toHaveAttribute('data-still')

    pass(100)
    fireEvent.click(getByText('Pick'))
    expect(around.className).toContain('_d_2s')
    expect(boxes(container)).toEqual([around])
    pass(1000)
    expect(boxes(container)).toEqual([around])
  })

  it('tells the owner of a list in another one of a press outside of both', () => {
    const onOpenChange = mock()
    const { container } = render(
      <Nested inner={{ onOpenChange, open: true }} />,
    )
    fireEvent.click(document.body)
    expect(onOpenChange.mock.calls).toEqual([[false]])
    pass(150)
    expect(boxes(container)).toHaveLength(0)
  })
})

describe('A list taller than the screen', () => {
  withFakeTimers()
  const names = [
    'offsetHeight',
    'scrollHeight',
    'getBoundingClientRect',
  ] as const
  const own = Object.getOwnPropertyDescriptors(HTMLElement.prototype)
  const height = window.innerHeight
  /** The options are 900px tall, and the box has 60px more with the button under them */
  const listHeight = (list: HTMLElement) =>
    list.style.maxHeight ? Number.parseFloat(list.style.maxHeight) : 900
  let top = 0
  /** Pixels from the corner of the screen to that of what the box is fixed to */
  let moved = 0

  beforeEach(() => {
    moved = 0
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        if (this.role === 'listbox' || this.getAttribute('role') === 'listbox')
          return listHeight(this)
        const list = this.querySelector<HTMLElement>('[role=listbox]')
        return list ? listHeight(list) + 60 : 40
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      value: 900,
    })
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value(this: HTMLElement) {
        if (!this.hasAttribute('data-select-box'))
          return new DOMRect(20, top, 100, 40)
        const { bottom, left, top: from } = this.style
        const y = from
          ? Number.parseFloat(from)
          : window.innerHeight - Number.parseFloat(bottom) - this.offsetHeight
        return new DOMRect(
          Number.parseFloat(left) + moved,
          y + moved,
          216,
          this.offsetHeight,
        )
      },
    })
  })
  // Sizes left on every element would lay out the tests that run after these
  afterEach(() => {
    for (const name of names) {
      if (own[name])
        Object.defineProperty(HTMLElement.prototype, name, own[name])
      else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
    window.innerHeight = height
  })

  it.each([
    // 4px from the trigger and 10px from the end of the screen
    ['under its trigger', 100, '144px', '', 800 - 144 - 10 - 60],
    ['over it, where there is more room', 600, '', '204px', 600 - 14 - 60],
  ])('scrolls %s', (_, at, from, to, room) => {
    top = at
    window.innerHeight = 800
    const { container, getByRole } = render(
      <Select defaultOpen type="checkbox">
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer confirmButtonText="Done" showConfirmButton>
          <SelectOption value="a">A</SelectOption>
        </SelectContainer>
      </Select>,
    )
    const [box] = boxes(container)
    const list = getByRole('listbox')
    expect([box.style.top, box.style.bottom]).toEqual([from, to])
    expect(list.style.maxHeight).toBe(`${room}px`)
    expect(list.style.overflowY).toBe('auto')

    // As its options scroll, it stays as it is
    fireEvent.scroll(list)
    expect(list.style.maxHeight).toBe(`${room}px`)
    expect([box.style.top, box.style.bottom]).toEqual([from, to])

    window.innerHeight = 3000
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(list.style.maxHeight).toBe('')
    expect(list.style.overflowY).toBe('')
  })

  it.each([
    ['under', 100, '114px', ''],
    ['over', 600, '', '234px'],
  ])(
    'is %s its trigger in what moves all that is fixed in it',
    (_, at, from, to) => {
      top = at
      moved = 30
      window.innerHeight = 800
      const { container } = render(
        <Select defaultOpen>
          <SelectTrigger>Pick</SelectTrigger>
          <SelectContainer>
            <SelectOption value="a">A</SelectOption>
          </SelectContainer>
        </Select>,
      )
      const [box] = boxes(container)
      expect([box.style.top, box.style.bottom]).toEqual([from, to])
      expect(box.style.left).toBe('-10px')
    },
  )

  it.each([
    // The thirteenth of them is at 600px, and 44px tall
    ['in the middle of the last option there is room for', 640, 0, 622],
    ['there as well with a line over the options', 640, 7, 629],
    ['before one that not even its middle has room for', 621, 0, 572],
    ['after one and a half', 72, 0, 72],
    ['where the room does without one and a half', 71, 0, 71],
  ])('is cut %s', (_, room, line, cut) => {
    top = 100
    window.innerHeight = 144 + 10 + 60 + room
    const { container, getByRole } = render(
      <Select>
        <SelectTrigger>Pick</SelectTrigger>
        <SelectContainer>
          {Array.from({ length: 20 }, (_, index) => (
            <SelectOption key={index} value={String(index)}>
              {index}
            </SelectOption>
          ))}
        </SelectContainer>
      </Select>,
    )
    const rectOf = HTMLElement.prototype.getBoundingClientRect
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value(this: HTMLElement) {
        const list = this.closest<HTMLElement>('[role=listbox]')
        if (!list) return rectOf.call(this)
        if (this === list) return { height: 0, top: 159 } as DOMRect
        const at = Number(this.dataset.value) * 50 + line
        return { height: 44, top: 159 + at - list.scrollTop } as DOMRect
      },
    })
    fireEvent.click(container.querySelector('button')!)
    const list = getByRole('listbox')
    expect(list.style.maxHeight).toBe(`${cut}px`)

    // It stays as tall as its options scroll
    list.scrollTop = 130
    fireEvent.scroll(list)
    expect(list.style.maxHeight).toBe(`${cut}px`)
  })
})
