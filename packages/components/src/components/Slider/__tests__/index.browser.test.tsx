import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, screen } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { Slider, type SliderProps } from '../index'

const Volume = (props: SliderProps) => (
  <Slider
    aria-label="Volume"
    defaultValue={315}
    max={1000}
    min={1}
    {...props}
  />
)
const range = () => screen.getByRole<HTMLInputElement>('slider')
const field = () => screen.getByRole<HTMLInputElement>('textbox')
const type = (text: string) =>
  fireEvent.change(field(), { target: { value: text } })

describe('Slider', () => {
  it.each<[string, SliderProps]>([
    ['the field and the ends', {}],
    ['the track alone', { showInput: false, showRange: false }],
    ['nothing to do', { disabled: true }],
  ])('renders %s', (_, props) => {
    expect(render(<Volume {...props} />).container).toMatchSnapshot()
  })

  it('is a slider with a name, its ends and its value', () => {
    render(<Volume />)
    expect(range()).toHaveAccessibleName('Volume')
    expect(range()).toHaveAttribute('min', '1')
    expect(range()).toHaveAttribute('max', '1000')
    expect(range().value).toBe('315')
    expect(field()).toHaveAccessibleName('Value')
    expect(field()).toHaveValue('315')
  })

  it.each<[string, SliderProps, string]>([
    ['the share of its value', {}, String(314 / 999)],
    ['nothing at its start', { defaultValue: undefined }, '0'],
    ['nothing where there is nowhere to go', { max: 1 }, '0'],
  ])('fills %s', (_, props, share) => {
    render(<Volume {...props} />)
    expect(range().style.getPropertyValue('--sliderShare')).toBe(share)
  })

  it('tells every value on the way', () => {
    const onChange = mock()
    render(<Volume onChange={onChange} />)
    fireEvent.change(range(), { target: { value: '400' } })
    fireEvent.change(range(), { target: { value: '500' } })
    expect(onChange.mock.calls).toEqual([[400], [500]])
    expect(field()).toHaveValue('500')
  })

  it.each<[string, string, () => void, number[], string]>([
    [
      'Enter',
      '1,000',
      () => fireEvent.keyDown(field(), { key: 'Enter' }),
      [1000],
      '1000',
    ],
    ['leaving', '20', () => fireEvent.blur(field()), [20], '20'],
    [
      'a number past the end',
      '5000',
      () => fireEvent.blur(field()),
      [1000],
      '1000',
    ],
    [
      'a number before the start',
      '-5',
      () => fireEvent.blur(field()),
      [1],
      '1',
    ],
    ['no number', 'loud', () => fireEvent.blur(field()), [], '315'],
    ['the same number', '315', () => fireEvent.blur(field()), [], '315'],
  ])('takes what is typed, with %s', (_, text, done, calls, shown) => {
    const onChange = mock()
    render(<Volume onChange={onChange} />)
    type(text)
    expect(range().value).toBe('315')
    expect(field()).toHaveValue(text)
    done()
    expect(onChange.mock.calls.flat()).toEqual(calls)
    expect(field()).toHaveValue(shown)
  })

  it('keeps Enter from the form, and nothing else', () => {
    render(<Volume />)
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(false)
    expect(fireEvent.keyDown(field(), { key: '1' })).toBe(true)
    // It ends a word in an input method
    expect(
      fireEvent.keyDown(field(), { isComposing: true, key: 'Enter' }),
    ).toBe(true)
  })

  it('goes back when the finger on it scrolls the page', () => {
    const onChange = mock()
    const onPointerCancel = mock()
    const onPointerDown = mock()
    render(
      <Volume
        onChange={onChange}
        onPointerCancel={onPointerCancel}
        onPointerDown={onPointerDown}
      />,
    )
    fireEvent.pointerDown(range())
    fireEvent.change(range(), { target: { value: '700' } })
    fireEvent.pointerCancel(range())
    expect(onChange.mock.calls).toEqual([[700], [315]])
    expect(range().value).toBe('315')
    expect(onPointerDown).toHaveBeenCalledTimes(1)
    expect(onPointerCancel).toHaveBeenCalledTimes(1)
  })

  it('leaves its value to an owner', () => {
    function Owner() {
      const [value, setValue] = useState(10)
      return (
        <Volume
          onChange={(next) => next <= 100 && setValue(next)}
          value={value}
        />
      )
    }
    render(<Owner />)
    fireEvent.change(range(), { target: { value: '500' } })
    expect(field()).toHaveValue('10')
    fireEvent.change(range(), { target: { value: '50' } })
    expect(field()).toHaveValue('50')
  })

  it('is sent once and reset with a form', () => {
    render(
      <form>
        <Volume name="volume" />
      </form>,
    )
    const form = document.querySelector('form')!
    fireEvent.change(range(), { target: { value: '20' } })
    expect([...new FormData(form).entries()]).toEqual([['volume', '20']])
    act(() => form.reset())
    expect(range().value).toBe('315')
    expect(field()).toHaveValue('315')
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLInputElement>()
    const colors = {
      border: 'gray',
      disabledPrimary: 'plum',
      handle: 'ivory',
      inputBackground: 'white',
      inputDisabledBackground: 'silver',
      inputDisabledText: 'tan',
      primary: 'blue',
      primary20: 'navy',
      primary50: 'teal',
      text: 'black',
      track: 'khaki',
    }
    const { container } = render(
      <Volume
        ref={ref}
        aria-describedby="hint"
        className="own"
        classNames={{
          container: 'box',
          input: 'field',
          max: 'max',
          min: 'min',
        }}
        colors={colors}
        inputLabel="Exact volume"
      />,
    )
    expect(ref.current).toBe(range())
    expect(range()).toHaveClass('own')
    expect(range()).toHaveAttribute('aria-describedby', 'hint')
    expect(field()).toHaveClass('field')
    expect(field()).toHaveAccessibleName('Exact volume')
    expect(container.querySelector('.min')).toHaveTextContent('1')
    expect(container.querySelector('.max')).toHaveTextContent('1000')
    const style = container.querySelector('.box')?.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
