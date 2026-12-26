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
import { act, fireEvent, render, screen, within } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { ColorPicker, type ColorPickerProps } from '../index'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const opener = () => screen.getByRole('button', { name: /^Choose a color/ })
const panel = () => screen.queryByRole('dialog', { hidden: true })
const inside = () => within(panel()!)
const code = () =>
  screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Color code' })
const field = () => code()[0]!
const area = () => inside().getByRole('slider', { name: /Saturation/ })
const bar = (name: string) =>
  inside().getByRole<HTMLInputElement>('slider', { name })
const type = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } })
const setMouse = (mouse: boolean) =>
  spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: mouse && query.includes('pointer: fine'),
        media: query,
      }) as MediaQueryList,
  )

describe('ColorPicker', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    setMouse(true)
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  it.each<[string, ColorPickerProps, boolean]>([
    ['nothing yet', {}, false],
    ['a color', { defaultValue: '#774CC5' }, false],
    ['nothing to do', { defaultValue: '#774CC5', disabled: true }, false],
    ['its panel', { alpha: true, defaultValue: '#774CC580' }, true],
  ])('renders %s', (_, props, open) => {
    const { container } = render(<ColorPicker id="color" {...props} />)
    if (open) fireEvent.click(opener())
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  describe('typed', () => {
    it.each<[string, ColorPickerProps, string, string]>([
      ['six digits', {}, '774cc5', '#774CC5'],
      ['a code that is pasted', {}, '#774CC5', '#774CC5'],
      ['eight digits', { alpha: true }, '774CC580', '#774CC580'],
    ])('takes %s at once', (_, props, text, value) => {
      const onChange = mock()
      render(<ColorPicker onChange={onChange} {...props} />)
      type(field(), text)
      expect(onChange.mock.calls).toEqual([[value]])
      expect(field().value).toBe(value)
    })

    it.each([
      ['Enter', () => fireEvent.keyDown(field(), { key: 'Enter' })],
      ['leaving', () => fireEvent.blur(field())],
    ])('takes three digits on %s, as more may come', (_, done) => {
      const onChange = mock()
      render(<ColorPicker onChange={onChange} />)
      type(field(), 'f00')
      expect(onChange).not.toHaveBeenCalled()
      expect(field().value).toBe('F00')
      done()
      expect(onChange.mock.calls).toEqual([['#FF0000']])
      expect(field().value).toBe('#FF0000')
      done()
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('goes back from anything else, and clears with nothing', () => {
      const onChange = mock()
      render(<ColorPicker defaultValue="#774CC5" onChange={onChange} />)
      type(field(), 'violet')
      fireEvent.blur(field())
      expect(field().value).toBe('#774CC5')
      type(field(), '774cc5')
      expect(onChange).not.toHaveBeenCalled()
      type(field(), '')
      expect(onChange.mock.calls).toEqual([['']])
      type(field(), ' ')
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('keeps Enter from the form, and nothing else', () => {
      render(<ColorPicker />)
      const press = (key: string, more = {}) =>
        fireEvent.keyDown(field(), { key, ...more })
      expect(press('Enter')).toBe(false)
      expect(press('a')).toBe(true)
      expect(press('Enter', { isComposing: true })).toBe(true)
    })
  })

  describe('picked', () => {
    it('drags over the area, and leaves the hue where it is', () => {
      const onChange = mock()
      render(<ColorPicker defaultValue="#774CC5" onChange={onChange} />)
      fireEvent.click(opener())
      expect(area()).toHaveAttribute(
        'aria-valuetext',
        'Saturation 61%, Brightness 77%',
      )
      spyOn(area(), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(100, 100, 200, 100),
      )
      const setPointerCapture = mock()
      area().setPointerCapture = setPointerCapture
      const at = (clientX: number, clientY: number, buttons = 1) => ({
        buttons,
        clientX,
        clientY,
        pointerId: 7,
      })
      fireEvent.pointerDown(area(), at(300, 100))
      expect(setPointerCapture).toHaveBeenCalledWith(7)
      expect(field().value).toBe('#5B00FF')
      fireEvent.pointerMove(area(), at(200, 150))
      expect(area()).toHaveAttribute(
        'aria-valuetext',
        'Saturation 50%, Brightness 50%',
      )
      fireEvent.pointerMove(area(), at(0, 0, 0))
      expect(area()).toHaveAttribute('aria-valuenow', '50')
      // Past the corner, which is black
      fireEvent.pointerMove(area(), at(50, 500))
      expect(field().value).toBe('#000000')
      expect(bar('Hue').value).toBe('261')
      fireEvent.pointerMove(area(), at(50, 50))
      expect(field().value).toBe('#FFFFFF')
      expect(bar('Hue').value).toBe('261')
      fireEvent.pointerMove(area(), at(300, 100))
      expect(field().value).toBe('#5B00FF')
    })

    it.each<[string, object, string]>([
      ['ArrowRight', {}, 'Saturation 51%, Brightness 50%'],
      ['ArrowLeft', { shiftKey: true }, 'Saturation 40%, Brightness 50%'],
      ['ArrowUp', { shiftKey: true }, 'Saturation 50%, Brightness 60%'],
      ['ArrowDown', {}, 'Saturation 50%, Brightness 49%'],
      ['a', {}, 'Saturation 50%, Brightness 50%'],
    ])('moves over the area with %s %p', (key, more, text) => {
      render(<ColorPicker defaultValue="#804040" />)
      fireEvent.click(opener())
      fireEvent.keyDown(area(), { key, ...more })
      expect(area()).toHaveAttribute('aria-valuetext', text)
    })

    it('turns the hue and the opacity', () => {
      const onChange = mock()
      render(<ColorPicker alpha defaultValue="#FF0000" onChange={onChange} />)
      fireEvent.click(opener())
      expect(bar('Hue')).toHaveAttribute('aria-valuetext', '0°')
      fireEvent.change(bar('Hue'), { target: { value: '120' } })
      fireEvent.change(bar('Opacity'), { target: { value: '50' } })
      expect(onChange.mock.calls).toEqual([['#00FF00'], ['#00FF0080']])
      expect(bar('Opacity')).toHaveAttribute('aria-valuetext', '50%')
      fireEvent.keyDown(bar('Hue'), { key: 'ArrowRight', shiftKey: true })
      expect(bar('Hue').value).toBe('130')
      fireEvent.keyDown(bar('Opacity'), { key: 'ArrowDown', shiftKey: true })
      expect(bar('Opacity').value).toBe('40')
      expect(fireEvent.keyDown(bar('Hue'), { key: 'ArrowLeft' })).toBe(true)
      expect(
        fireEvent.keyDown(bar('Hue'), { key: 'Tab', shiftKey: true }),
      ).toBe(true)
    })

    it.each([
      ['HEX', '#774CC5', '00f', '#0000FF'],
      ['RGB', '119, 76, 197', '0 0 255', '#0000FF'],
      ['RGB', '119, 76, 197', 'rgb(0, 0, 256)', undefined],
      ['RGB', '119, 76, 197', '0, 0, 255, 50%', '#0000FF'],
      ['HSL', '261, 51%, 54%', '240, 100, 50', '#0000FF'],
      ['HSL', '261, 51%, 54%', '240, 100%', undefined],
    ])('writes %s as %s, and reads "%s"', (format, shown, typed, value) => {
      const onChange = mock()
      render(<ColorPicker defaultValue="#774CC5" onChange={onChange} />)
      fireEvent.click(opener())
      fireEvent.change(inside().getByRole('combobox', { name: 'Format' }), {
        target: { value: format },
      })
      const text = code()[1]!
      expect(text.value).toBe(shown)
      type(text, typed)
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.blur(text)
      expect(onChange.mock.calls.flat()).toEqual(value ? [value] : [])
      expect(field().value).toBe(value ?? '#774CC5')
    })

    it.each([
      ['HEX', '#774CC580', '0000FF40', '#0000FF40'],
      // All of it where it does not say
      ['HEX', '#774CC580', '#00F', '#0000FF'],
      ['RGB', '119, 76, 197, 50%', '0, 0, 255, 25%', '#0000FF40'],
      ['RGB', '119, 76, 197, 50%', '0 0 255 / .25', '#0000FF40'],
      ['RGB', '119, 76, 197, 50%', '0, 0, 255, 25', '#0000FF40'],
      ['RGB', '119, 76, 197, 50%', '0, 0, 255, 200%', '#0000FF'],
      ['RGB', '119, 76, 197, 50%', '0, 0, 255, 1, 2', undefined],
      ['HSL', '261, 51%, 54%, 50%', '240, 100%, 50%', '#0000FF'],
      ['HSL', '261, 51%, 54%, 50%', '240, 100%, 50%, 0%', '#0000FF00'],
    ])(
      'writes %s with its opacity as %s, and reads "%s"',
      (format, shown, typed, value) => {
        const onChange = mock()
        render(
          <ColorPicker alpha defaultValue="#774CC580" onChange={onChange} />,
        )
        fireEvent.click(opener())
        fireEvent.change(inside().getByRole('combobox', { name: 'Format' }), {
          target: { value: format },
        })
        const text = code()[1]!
        expect(text.value).toBe(shown)
        type(text, typed)
        fireEvent.blur(text)
        expect(onChange.mock.calls.flat()).toEqual(value ? [value] : [])
      },
    )

    it('does not write an opacity of all of it', () => {
      render(<ColorPicker alpha defaultValue="#774CC5" />)
      fireEvent.click(opener())
      for (const [format, shown] of [
        ['HEX', '#774CC5'],
        ['RGB', '119, 76, 197'],
        ['HSL', '261, 51%, 54%'],
      ] as const) {
        fireEvent.change(inside().getByRole('combobox', { name: 'Format' }), {
          target: { value: format },
        })
        expect(code()[1]!.value).toBe(shown)
      }
    })

    it('gives a press beside its text to the text', () => {
      const { rerender } = render(
        <ColorPicker classNames={{ field: 'field' }} />,
      )
      const frame = () => document.querySelector('.field')!
      expect(fireEvent.mouseDown(frame())).toBe(false)
      expect(field()).toHaveFocus()
      expect(fireEvent.mouseDown(field())).toBe(true)
      rerender(<ColorPicker classNames={{ field: 'field' }} disabled />)
      expect(fireEvent.mouseDown(frame())).toBe(true)
    })

    it.each([
      [undefined, '200px'],
      [300, '300px'],
      ['100%', '100%'],
    ])('is as wide as %p', (width, value) => {
      const { container } = render(<ColorPicker width={width} />)
      expect(
        (container.firstElementChild as HTMLElement).style.getPropertyValue(
          '--colorWidth',
        ),
      ).toBe(value)
    })

    it('starts from the main color where there is none, and takes it once it moves', () => {
      const onChange = mock()
      render(
        <ColorPicker colors={{ primary: '#2CA353' }} onChange={onChange} />,
      )
      fireEvent.click(opener())
      expect(code()[1]!.value).toBe('#2CA353')
      expect(field().value).toBe('')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.keyDown(area(), { key: 'ArrowUp' })
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(field().value).toBe(code()[1]!.value)
    })

    it.each<[string, () => void, boolean]>([
      ['Escape', () => fireEvent.keyDown(area(), { key: 'Escape' }), true],
      [
        'Escape on its button',
        () => fireEvent.keyDown(opener(), { key: 'Escape' }),
        true,
      ],
      [
        'Escape in its field',
        () => fireEvent.keyDown(field(), { key: 'Escape' }),
        true,
      ],
      [
        'Escape with focus nowhere',
        () => fireEvent.keyDown(document.body, { key: 'Escape' }),
        true,
      ],
      ['its button', () => fireEvent.click(opener()), false],
      ['a press outside', () => fireEvent.pointerDown(document.body), false],
      ['focus elsewhere', () => screen.getByText('After').focus(), false],
    ])('keeps the color as %s closes it', (_, close, back) => {
      render(
        <>
          <ColorPicker defaultValue="#804040" />
          <button>After</button>
        </>,
      )
      fireEvent.click(opener())
      expect(opener()).toHaveAttribute('aria-expanded', 'true')
      act(() => area().focus())
      fireEvent.keyDown(area(), { key: 'ArrowRight' })
      const picked = field().value
      act(close)
      expect(opener()).toHaveAttribute('aria-expanded', 'false')
      if (back) expect(opener()).toHaveFocus()
      pass(150)
      expect(panel()).toBeNull()
      expect(field().value).toBe(picked)
      expect(picked).not.toBe('#804040')
    })
  })

  it('leaves Escape elsewhere, and other keys, to the page', () => {
    const onKeyDown = mock()
    render(
      <div onKeyDown={onKeyDown}>
        <ColorPicker />
        <button>After</button>
      </div>,
    )
    fireEvent.click(opener())
    fireEvent.keyDown(screen.getByText('After'), { key: 'Escape' })
    fireEvent.keyDown(opener(), { key: 'Shift' })
    expect(onKeyDown).toHaveBeenCalledTimes(2)
    expect(opener()).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(opener(), { key: 'Escape' })
    expect(onKeyDown).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(opener(), { key: 'Escape' })
    expect(onKeyDown).toHaveBeenCalledTimes(3)
  })

  describe('with a finger', () => {
    beforeEach(() => {
      setMouse(false)
    })

    it('counts a color once it is confirmed', () => {
      const onChange = mock()
      render(<ColorPicker defaultValue="#804040" onChange={onChange} />)
      fireEvent.click(opener())
      expect(panel()).toHaveAccessibleName('Choose a color')
      expect(area()).toHaveFocus()
      fireEvent.keyDown(area(), { key: 'ArrowRight', shiftKey: true })
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(inside().getByText('Cancel'))
      pass(160)
      expect(panel()).toBeNull()
      expect(field().value).toBe('#804040')

      fireEvent.click(opener())
      expect(area()).toHaveAttribute('aria-valuenow', '50')
      fireEvent.click(inside().getByText('Confirm'))
      expect(onChange).not.toHaveBeenCalled()
      pass(160)
      fireEvent.click(opener())
      type(code()[1]!, '0000FF')
      fireEvent.click(inside().getByText('Confirm'))
      expect(onChange.mock.calls).toEqual([['#0000FF']])
      expect(opener()).toHaveFocus()
    })

    it.each<[string, () => void]>([
      ['a press outside', () => fireEvent.click(panel()!)],
      [
        'Escape',
        () => fireEvent(panel()!, new Event('cancel', { cancelable: true })),
      ],
    ])('brings the color back on %s', (_, cancel) => {
      render(<ColorPicker defaultValue="#804040" />)
      fireEvent.click(opener())
      fireEvent.click(area())
      type(code()[1]!, '0000FF')
      expect(opener()).toHaveAttribute('aria-expanded', 'true')
      act(cancel)
      expect(opener()).toHaveAttribute('aria-expanded', 'false')
      expect(field().value).toBe('#804040')
    })

    it('takes the color it starts from where there is none', () => {
      const onChange = mock()
      render(
        <ColorPicker colors={{ primary: '#2CA353' }} onChange={onChange} />,
      )
      fireEvent.click(opener())
      fireEvent.click(inside().getByText('Confirm'))
      expect(onChange.mock.calls).toEqual([['#2CA353']])
    })
  })

  it.each([
    ['a popup', true],
    ['a dialog', false],
  ])(
    'shows the color beside its code in %s where it is asked to',
    (_, mouse) => {
      setMouse(mouse)
      const { rerender } = render(<ColorPicker defaultValue="#804040" />)
      fireEvent.click(opener())
      expect(panel()!.querySelector('.swatch')).toBeNull()

      rerender(
        <ColorPicker
          classNames={{ swatch: 'swatch' }}
          defaultValue="#804040"
          swatch
        />,
      )
      const swatch = panel()!.querySelector<HTMLElement>('.swatch')!
      expect(swatch).toHaveAttribute('aria-hidden', 'true')
      expect(swatch.nextElementSibling).toBe(code()[1]!)
      expect(swatch.style.background).toContain('#804040')
      // As it is dragged or typed, before it is confirmed
      fireEvent.keyDown(area(), { key: 'ArrowRight', shiftKey: true })
      expect(swatch.style.background).toContain(code()[1]!.value)
      expect(swatch.style.background).not.toContain('#804040')
      type(code()[1]!, '0000FF')
      expect(swatch.style.background).toContain('#0000FF')
      type(code()[1]!, 'GG')
      expect(swatch.style.background).toContain('#0000FF')
    },
  )

  it('shows squares behind a color that can be transparent', () => {
    render(
      <ColorPicker
        alpha
        classNames={{ swatch: 'swatch' }}
        defaultValue="#80404080"
        swatch
      />,
    )
    fireEvent.click(opener())
    expect(
      panel()!.querySelector<HTMLElement>('.swatch')!.style.background,
    ).toContain('repeating-conic-gradient')
  })

  it('leaves its value to an owner', () => {
    function Owner() {
      const [value, setValue] = useState('#774CC580')
      return (
        <>
          <ColorPicker
            onChange={(next) => next !== '#000000' && setValue(next)}
            value={value}
          />
          <button onClick={() => setValue('red')}>Red</button>
        </>
      )
    }
    render(<Owner />)
    // Not one that can be transparent
    expect(field().value).toBe('#774CC5')
    type(field(), '000000')
    expect(field().value).toBe('#774CC5')
    type(field(), '0000FF')
    expect(field().value).toBe('#0000FF')
    fireEvent.click(screen.getByText('Red'))
    expect(field().value).toBe('')
  })

  it('is sent, asked for and reset with a form, and named by a label', () => {
    render(
      <form>
        <label htmlFor="brand">Brand</label>
        <ColorPicker defaultValue="#774CC5" id="brand" name="brand" required />
      </form>,
    )
    const form = document.querySelector('form')!
    const sent = form.querySelector<HTMLInputElement>('[name="brand"]')!
    expect(document.querySelector('#brand')).toBe(field())
    expect(sent.required).toBe(true)
    sent.focus()
    expect(field()).toHaveFocus()
    // As the browser fills it in
    type(sent, '#ABCDEF')
    type(sent, 'red')
    expect([...new FormData(form).entries()]).toEqual([['brand', '#ABCDEF']])
    act(() => form.reset())
    expect(field().value).toBe('#774CC5')
  })

  it('takes an error, words, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const colors = {
      background: 'ivory',
      border: 'gray',
      caption: 'tan',
      error: 'red',
      inputBackground: 'white',
      inputDisabledBackground: 'silver',
      inputDisabledText: 'khaki',
      primary: 'blue',
      primaryFocus: 'teal',
      text: 'black',
    }
    render(
      <ColorPicker
        ref={ref}
        aria-label="대표 색"
        className="own"
        classNames={{
          button: 'button',
          errorMessage: 'message',
          input: 'input',
          panel: 'panel',
        }}
        colors={colors}
        data-testid="color"
        error
        errorMessage="색을 골라 주세요"
        labels={{ code: '색 코드', open: '색 고르기', title: '색상 선택' }}
      />,
    )
    const root = screen.getByRole('group', { name: '대표 색' })
    expect(ref.current).toBe(root)
    expect(root).toHaveClass('own')
    expect(root).toHaveAttribute('data-testid', 'color')
    expect(screen.getByRole('alert')).toHaveClass('message')
    const input = screen.getByRole('textbox', { name: '색 코드' })
    expect(input).toHaveClass('input')
    expect(input).toHaveAccessibleDescription('색을 골라 주세요')
    const button = screen.getByRole('button', { name: '색 고르기' })
    expect(button).toHaveClass('button')
    fireEvent.click(button)
    expect(screen.getByRole('dialog', { name: '색상 선택' })).toHaveClass(
      'panel',
    )
    const style = root.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
