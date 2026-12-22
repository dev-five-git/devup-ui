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
import { BottomSheet, type BottomSheetProps } from '../index'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const sheet = () => screen.getByRole('dialog') as HTMLDialogElement
const handle = () => screen.getByRole('button', { name: 'Close' })
const SIZES = [
  { label: '10', value: 'ten' },
  { label: '20', value: 'twenty' },
  { disabled: true, label: '50', value: 'fifty' },
]

function Page(props: Partial<BottomSheetProps>) {
  return (
    <>
      <button>Outside</button>
      <BottomSheet aria-label="Sheet" onClose={() => {}} open {...props} />
    </>
  )
}

/** Its owner, which closes it when asked */
function Owner({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(true)
  return (
    <Page
      onClose={() => {
        onClose()
        setOpen(false)
      }}
      open={open}
      title="Title"
    />
  )
}

describe('BottomSheet', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  it.each([
    ['something to read', { children: 'Body' }],
    [
      'a button',
      {
        action: { label: 'Apply', onClick: () => {} },
        cancelLabel: 'Not now',
        children: 'Body',
      },
    ],
    [
      'things to pick from',
      { options: SIZES, title: 'Items per page', value: 'ten' },
    ],
  ])('renders %s', (_, props) => {
    const html = stableAnimations(render(<Page {...props} />).container)
    // React numbers its ids in the order components render
    for (const element of html.querySelectorAll('[id]')) element.id = 'id'
    for (const name of ['aria-labelledby', 'aria-describedby']) {
      html.querySelector(`[${name}]`)?.setAttribute(name, 'id')
    }

    expect(html).toMatchSnapshot()
  })

  it('is a modal named by its title and described by what it says', () => {
    const showModal = spyOn(HTMLDialogElement.prototype, 'showModal')
    render(
      <Page aria-label={undefined} title="Filters">
        Body
      </Page>,
    )

    expect(showModal).toHaveBeenCalledTimes(1)
    expect(sheet()).toHaveAccessibleName('Filters')
    expect(sheet()).toHaveAccessibleDescription('Body')
  })

  it.each([
    ['itself', {}, () => sheet()],
    [
      'the option picked now',
      { options: SIZES, value: 'twenty' },
      () => screen.getByRole('button', { name: '20' }),
    ],
    [
      'the first option there is to pick',
      { options: [...SIZES].reverse() },
      () => screen.getByRole('button', { name: '20' }),
    ],
  ])('starts on %s and gives focus back', (_, props, first) => {
    const { rerender } = render(<Page {...props} open={false} />)
    const outside = screen.getByRole('button', { name: 'Outside' })
    outside.focus()

    rerender(<Page {...props} />)
    expect(first()).toHaveFocus()
    rerender(<Page {...props} open={false} />)
    pass(200)
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    expect(outside).toHaveFocus()
  })

  it('tells which option is picked, by whom', () => {
    const onSelect = mock()
    render(<Page onSelect={onSelect} options={SIZES} value="ten" />)

    expect(screen.getByRole('button', { name: '10' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: '20' }))
    expect(onSelect.mock.calls).toEqual([['twenty']])
    expect(screen.getByRole('button', { name: '50' })).toBeDisabled()
  })

  it.each([
    ['the handle', () => fireEvent.click(handle())],
    [
      'the cancel text',
      () => fireEvent.click(screen.getByRole('button', { name: 'Not now' })),
    ],
    [
      'Escape',
      () => fireEvent(sheet(), new Event('cancel', { cancelable: true })),
    ],
  ])('asks to close by %s', (_, press) => {
    const onClose = mock()
    const onClick = mock()
    render(
      <Page
        action={{ label: 'Apply', onClick }}
        cancelLabel="Not now"
        onClose={onClose}
      />,
    )

    press()
    expect(onClose).toHaveBeenCalledTimes(1)
    pass(1000)
    expect(sheet()).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  describe('laid out', () => {
    const own = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetHeight',
    )
    const animate = mock()
    const ownAnimate = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'animate',
    )
    beforeEach(() => {
      animate.mockClear()
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        configurable: true,
        get: () => 300,
      })
      Object.assign(HTMLElement.prototype, { animate })
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(100, 500, 400, 300),
      )
    })
    afterEach(() => {
      for (const [name, descriptor] of [
        ['offsetHeight', own],
        ['animate', ownAnimate],
      ] as const) {
        if (descriptor) {
          Object.defineProperty(HTMLElement.prototype, name, descriptor)
        } else Reflect.deleteProperty(HTMLElement.prototype, name)
      }
    })

    it.each([
      [[300, 100], [300, 100], 1],
      [[50, 600], [50, 600], 1],
      [[550, 600], [550, 600], 1],
      [[300, 850], [300, 850], 1],
      [[300, 600], [300, 600], 0],
      [[300, 600], [300, 100], 0],
      [[300, 100], [300, 600], 0],
    ])('pressed from %p to %p asks to close %p times', (down, up, times) => {
      const onClose = mock()
      const onPointerDown = mock()
      const onClick = mock()
      render(
        <Page
          onClick={onClick}
          onClose={onClose}
          onPointerDown={onPointerDown}
        />,
      )

      fireEvent.pointerDown(sheet(), { clientX: down[0], clientY: down[1] })
      fireEvent.click(sheet(), { clientX: up[0], clientY: up[1] })
      expect(onClose).toHaveBeenCalledTimes(times)
      expect(onPointerDown).toHaveBeenCalledTimes(1)
      expect(onClick).toHaveBeenCalledTimes(1)
    })

    /**
     * Drags by the title: pixels down from where it began, the milliseconds each move takes, and those
     * it is held still before it is let go
     */
    function drag(moves: number[], ms: number, end = 'pointerUp', held = 0) {
      const title = screen.getByText('Title')
      const at = (y: number) => ({ button: 0, clientY: 500 + y, pointerId: 1 })
      fireEvent.pointerDown(title, at(0))
      for (const y of moves) {
        pass(ms)
        fireEvent.pointerMove(title, at(y))
      }
      pass(held)
      fireEvent[end as 'pointerUp'](title, at(moves.at(-1) ?? 0))
    }
    const offset = () => sheet().style.getPropertyValue('--sheetDrag')

    it.each([
      ['a third of its height', [50, 101], 1000, 0, true],
      ['less', [50, 100], 1000, 0, false],
      ['a flick', [10, 30, 60], 10, 0, true],
      ['a flick in one move', [60], 10, 0, true],
      ['a flick back up', [250, 200, 140], 10, 0, false],
      ['far and slowly back up', [250, 200, 140], 1000, 0, true],
      ['a flick that slows down', [10, 60, 60, 60], 50, 0, false],
      ['a flick held still', [10, 30, 60], 10, 100, false],
      ['up', [-50, -150], 10, 0, false],
      ['hardly at all', [1, 3], 1000, 0, false],
    ])('dragged %s', (_, moves, ms, held, closes) => {
      const onClose = mock()
      render(<Owner onClose={onClose} />)

      drag(moves, ms, 'pointerUp', held)
      expect(onClose).toHaveBeenCalledTimes(closes ? 1 : 0)
      if (closes) {
        // It goes on from where it was let go
        expect(offset()).toBe(`${moves.at(-1)}px`)
        expect(sheet().className).toContain('200ms')
        pass(200)
        expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
      } else expect(offset()).toMatch(/^(0px)?$/)
    })

    it('follows the pointer and goes back to its place', () => {
      render(<Owner onClose={() => {}} />)

      drag([40, 80], 1000)
      expect(animate.mock.calls).toEqual([
        [
          { transform: ['translateY(80px)', 'none'] },
          { duration: 200, easing: 'ease-out' },
        ],
      ])
      expect(animate.mock.contexts).toEqual([sheet()])
    })

    it('goes back at once with reduced motion', () => {
      spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query.includes('reduce'),
            media: query,
          }) as MediaQueryList,
      )
      render(<Owner onClose={() => {}} />)

      drag([80], 1000)
      expect(offset()).toBe('0px')
      expect(animate).not.toHaveBeenCalled()
    })

    it('goes back when the drag is taken away or its owner keeps it open', () => {
      const onClose = mock()
      render(<Page onClose={onClose} title="Title" />)

      drag([200], 1000, 'pointerCancel')
      expect(onClose).not.toHaveBeenCalled()
      expect(offset()).toBe('0px')

      drag([200], 1000)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(offset()).toBe('200px')
      pass(1)
      expect(offset()).toBe('0px')
    })

    it('comes back to its place when it opens again on its way out', () => {
      const { rerender } = render(<Page title="Title" />)
      sheet().style.setProperty('--sheetDrag', '200px')
      rerender(<Page open={false} title="Title" />)
      expect(offset()).toBe('200px')

      rerender(<Page title="Title" />)
      expect(offset()).toBe('')
    })

    it('does not take a drag that ends on the handle for a press on it', () => {
      const onClose = mock()
      render(<Page onClose={onClose} title="Title" />)

      drag([40], 1000)
      fireEvent.click(handle())
      expect(onClose).not.toHaveBeenCalled()
      fireEvent.pointerDown(handle(), { button: 0, pointerId: 1 })
      fireEvent.pointerUp(handle(), { pointerId: 1 })
      fireEvent.click(handle())
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('follows one pointer, with its main button', () => {
      render(<Page title="Title" />)
      const title = screen.getByText('Title')

      fireEvent.pointerDown(title, { button: 2, clientY: 500, pointerId: 1 })
      fireEvent.pointerMove(title, { clientY: 600, pointerId: 1 })
      expect(offset()).toBe('')
      fireEvent.pointerDown(title, { button: 0, clientY: 500, pointerId: 1 })
      fireEvent.pointerDown(title, { button: 0, clientY: 500, pointerId: 2 })
      fireEvent.pointerMove(title, { clientY: 600, pointerId: 2 })
      fireEvent.pointerUp(title, { clientY: 600, pointerId: 2 })
      expect(offset()).toBe('')
      fireEvent.pointerMove(title, { clientY: 560, pointerId: 1 })
      expect(offset()).toBe('60px')
    })
  })

  it('takes a name for its handle, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDialogElement>()
    const colors = {
      background: 'ivory',
      backdrop: 'navy',
      border: 'gray',
      caption: 'tan',
      handle: 'pink',
      optionBackground: 'white',
      primary: 'red',
      selectedBackground: 'gold',
      text: 'black',
      title: 'blue',
    }
    render(
      <Page
        ref={ref}
        action={{ label: 'Apply', onClick: () => {} }}
        cancelLabel="취소"
        className="outer"
        classNames={{
          action: 'action',
          cancel: 'cancel',
          content: 'content',
          handle: 'handle',
          option: 'option',
          title: 'title',
        }}
        colors={colors}
        data-testid="sheet"
        handleLabel="닫기"
        options={SIZES}
        title="Title"
      />,
    )
    const style = ref.current?.getAttribute('style')

    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'sheet')
    expect(screen.getByRole('button', { name: '닫기' })).toHaveClass('handle')
    expect(screen.getByRole('button', { name: '취소' })).toHaveClass('cancel')
    expect(screen.getByRole('button', { name: 'Apply' })).toHaveClass('action')
    expect(ref.current?.querySelectorAll('.option')).toHaveLength(3)
    expect(ref.current?.querySelector('.title')).toHaveTextContent('Title')
    expect(ref.current?.querySelector('.content')).toHaveTextContent('102050')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
