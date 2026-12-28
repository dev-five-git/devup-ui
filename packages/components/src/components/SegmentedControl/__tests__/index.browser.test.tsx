import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, userEvent } from 'bun-test-env-dom'
import { createRef } from 'react'

import { SegmentedControl, type SegmentedControlProps } from '../index'

const OPTIONS = [
  { label: 'A week', value: 'week' },
  { label: 'A month', value: 'month' },
  { disabled: true, label: 'A year', value: 'year' },
]
const Spans = (props: Partial<SegmentedControlProps<string>>) => (
  <SegmentedControl aria-label="Visits of" options={OPTIONS} {...props} />
)
/** What is behind the option that is chosen, and which of how many it is at */
const thumb = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[role=radiogroup] > [aria-hidden]')
const place = (container: HTMLElement) =>
  ['--segment', '--segments'].map((name) =>
    thumb(container)?.style.getPropertyValue(name),
  )

describe('SegmentedControl', () => {
  it.each<[string, Partial<SegmentedControlProps<string>>]>([
    ['nothing chosen', {}],
    ['an option chosen', { defaultValue: 'month' }],
    ['nothing to do', { defaultValue: 'month', disabled: true }],
    ['options as wide as their labels', { defaultValue: 'month', fit: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Spans name="span" {...props} />)
    expect(container).toMatchSnapshot()
  })

  it('is a group of radios, of which it tells the one that is pressed', async () => {
    const onChange = mock()
    const { container, getByRole, getByText } = render(
      <Spans onChange={onChange} />,
    )
    expect(getByRole('radiogroup')).toHaveAccessibleName('Visits of')
    expect(thumb(container)).toBeNull()
    fireEvent.click(getByText('A month'))
    expect(getByRole('radio', { name: 'A month' })).toBeChecked()
    expect(place(container)).toEqual(['1', '3'])
    fireEvent.click(getByText('A year'))
    expect(place(container)).toEqual(['1', '3'])
    getByRole('radio', { name: 'A month' }).focus()
    await act(() => userEvent.keyboard('{ArrowLeft}'))
    expect(place(container)).toEqual(['0', '3'])
    expect(onChange.mock.calls).toEqual([['month'], ['week']])
  })

  it('leaves its value to an owner', () => {
    const onChange = mock()
    const { container, getByText, rerender } = render(
      <Spans onChange={onChange} value="week" />,
    )
    fireEvent.click(getByText('A month'))
    expect(onChange.mock.calls).toEqual([['month']])
    expect(place(container)).toEqual(['0', '3'])
    rerender(<Spans value="month" />)
    expect(place(container)).toEqual(['1', '3'])
  })

  it('takes values that are not texts', () => {
    const onChange = mock()
    const { getByText } = render(
      <SegmentedControl
        defaultValue={false}
        onChange={onChange}
        options={[
          { label: 'Off', value: false },
          { label: 'On', value: true },
        ]}
      />,
    )
    fireEvent.click(getByText('On'))
    expect(onChange.mock.calls).toEqual([[true]])
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const colors = {
      background: 'ivory',
      disabledText: 'silver',
      hoverBackground: 'beige',
      primary: 'green',
      selectedBackground: 'white',
      selectedBorder: 'gray',
      selectedText: 'black',
      text: 'tan',
    }
    const { container, getAllByRole } = render(
      <Spans
        ref={ref}
        className="own"
        classNames={{ option: 'option', thumb: 'thumb' }}
        colors={colors}
        data-testid="span"
        defaultValue="week"
      />,
    )
    expect(ref.current).toHaveAttribute('role', 'radiogroup')
    expect(ref.current).toHaveClass('own')
    expect(ref.current).toHaveAttribute('data-testid', 'span')
    expect(thumb(container)).toHaveClass('thumb')
    for (const radio of getAllByRole('radio')) {
      expect(radio.nextElementSibling).toHaveClass('option')
    }
    const style = ref.current!.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
    expect(ref.current!.style.getPropertyValue('--primaryFocus')).toBe(
      'initial',
    )
  })
})

describe('SegmentedControl that fits its labels', () => {
  // The first two options are 60px and 100px wide
  const SIDES: Record<string, [number, number]> = {
    'A month': [60, 160],
    'A week': [0, 60],
  }
  const { animate: ownAnimate, getBoundingClientRect } = HTMLElement.prototype
  let progress: number | null
  const animate = mock(() => ({
    effect: { getComputedTiming: () => ({ progress }) },
  }))
  const moves = () => animate.mock.calls as unknown as [unknown, unknown][]

  beforeEach(() => {
    progress = null
    animate.mockClear()
    Object.assign(HTMLElement.prototype, {
      animate,
      getBoundingClientRect(this: HTMLElement) {
        const [left, right] = SIDES[this.textContent] ?? [0, 0]
        return { left, right, width: right - left }
      },
    })
  })
  afterEach(() => {
    Object.assign(HTMLElement.prototype, {
      animate: ownAnimate,
      getBoundingClientRect,
    })
  })

  it('has what is behind an option in its column, and slides it to the next', () => {
    const { container, getByText } = render(<Spans fit />)
    fireEvent.click(getByText('A week'))
    expect(place(container)).toEqual(['0', '3'])
    // It has not been anywhere before
    expect(animate).not.toHaveBeenCalled()

    fireEvent.click(getByText('A month'))
    expect(animate.mock.contexts).toEqual([thumb(container)!])
    expect(moves()).toEqual([
      [
        { left: ['-60px', '0px'], right: ['100px', '0px'] },
        { duration: 200, easing: 'ease-out' },
      ],
    ])
  })

  it('goes on from where it is on its way', () => {
    const { getByText } = render(<Spans defaultValue="week" fit />)
    fireEvent.click(getByText('A month'))
    // Half of the way: from 30px to 110px
    progress = 0.5
    fireEvent.click(getByText('A week'))
    expect(moves()[1][0]).toEqual({
      left: ['30px', '0px'],
      right: ['-50px', '0px'],
    })
  })

  it('is there at once without a layout, and for those who asked for less motion', () => {
    const { getByText, rerender } = render(<Spans defaultValue="week" fit />)
    const { matchMedia } = window
    window.matchMedia = (() => ({ matches: true })) as never
    fireEvent.click(getByText('A month'))
    window.matchMedia = matchMedia
    rerender(
      <Spans fit options={OPTIONS.map((own) => ({ ...own, label: '' }))} />,
    )
    fireEvent.click(document.querySelector('input')!)
    expect(animate).not.toHaveBeenCalled()
  })

  it('forgets where it was once nothing is chosen', () => {
    const { rerender } = render(<Spans fit value="week" />)
    rerender(<Spans fit value="none" />)
    rerender(<Spans fit value="month" />)
    expect(animate).not.toHaveBeenCalled()
  })
})
