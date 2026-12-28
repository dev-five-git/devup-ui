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
    const copy = stableAnimations(container)
    // They count up over all of the tests that run
    for (const node of copy.querySelectorAll('[aria-describedby^="_r_"]')) {
      copy
        .querySelector(`[id="${node.getAttribute('aria-describedby')}"]`)!
        .setAttribute('id', 'sign')
      node.setAttribute('aria-describedby', 'sign')
    }
    expect(copy).toMatchSnapshot()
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

    it.each<[string, boolean, string, string | undefined]>([
      ['#774CC5', false, '00f', '#0000FF'],
      ['#774CC5', false, '0000FF', '#0000FF'],
      ['#774CC5', false, 'violet', undefined],
      ['#774CC580', true, '0000FF40', '#0000FF40'],
      // All of it where it does not say
      ['#774CC580', true, '#00F', '#0000FF'],
    ])(
      'writes %s in the panel, and reads "%s"',
      (shown, alpha, text, value) => {
        const onChange = mock()
        render(
          <ColorPicker
            alpha={alpha}
            defaultValue={shown}
            onChange={onChange}
          />,
        )
        fireEvent.click(opener())
        expect(code()[1]!.value).toBe(shown)
        type(code()[1]!, text)
        fireEvent.blur(code()[1]!)
        expect(onChange.mock.calls.at(-1)).toEqual(value ? [value] : undefined)
      },
    )

    describe('in numbers', () => {
      const open = (format: string, props: ColorPickerProps = {}) => {
        const onChange = mock()
        render(
          <ColorPicker defaultValue="#774CC5" onChange={onChange} {...props} />,
        )
        fireEvent.click(opener())
        turn(format)
        return onChange
      }
      const turn = (format: string) =>
        fireEvent.change(inside().getByRole('combobox', { name: 'Format' }), {
          target: { value: format },
        })
      const cell = (name: string) =>
        inside().getByRole<HTMLInputElement>('textbox', { name })
      const three = () =>
        within(inside().getByRole('group', { name: 'Color code' }))
          .getAllByRole<HTMLInputElement>('textbox')
          .map((input) => input.value)
      const paste = (input: HTMLElement, text: string) =>
        fireEvent.paste(input, { clipboardData: { getData: () => text } })

      it.each([
        ['RGB', ['119', '76', '197'], ['Red', 'Green', 'Blue']],
        ['HSL', ['261', '51', '54'], ['Hue', 'Saturation', 'Lightness']],
      ])(
        'has three of %s, and those of HSL with a sign',
        (format, has, names) => {
          open(format)
          expect(three()).toEqual(has)
          const signs = names.map(
            (name) => cell(name).closest('label')!.textContent,
          )
          expect(signs).toEqual(
            format === 'HSL' ? ['', '%', '%'] : ['', '', ''],
          )
          for (const [at, name] of names.entries()) {
            expect(cell(name)).toHaveAccessibleDescription(signs[at])
          }
          turn('HEX')
          expect(code()[1]!.value).toBe('#774CC5')
        },
      )

      it('counts as it is typed, and is no larger than it can be', () => {
        const onChange = open('RGB', { defaultValue: '#000000' })
        cell('Red').focus()
        type(cell('Red'), '3')
        type(cell('Red'), '30')
        type(cell('Red'), '300')
        expect(cell('Red').value).toBe('300')
        expect(onChange.mock.calls).toEqual([
          ['#030000'],
          ['#1E0000'],
          ['#FF0000'],
        ])
        fireEvent.blur(cell('Red'))
        expect(cell('Red').value).toBe('255')
        type(cell('Green'), '007x')
        expect(cell('Green').value).toBe('007')
        expect(fireEvent.keyDown(cell('Green'), { key: 'Enter' })).toBe(false)
        expect(cell('Green').value).toBe('7')
        const typing = { isComposing: true, key: 'Enter' }
        expect(fireEvent.keyDown(cell('Green'), typing)).toBe(true)
        expect(fireEvent.keyDown(cell('Green'), { key: 'Tab' })).toBe(true)
      })

      it('goes back to what it was where it is left with nothing', () => {
        const onChange = open('RGB')
        act(() => cell('Red').focus())
        type(cell('Red'), '11')
        type(cell('Red'), '')
        expect(cell('Red').value).toBe('')
        expect(onChange.mock.calls).toEqual([['#0B4CC5'], ['#774CC5']])
        fireEvent.blur(cell('Red'))
        expect(cell('Red').value).toBe('119')
      })

      it('steps with the arrows, by ten with Shift', () => {
        open('HSL')
        const press = (key: string, shiftKey = false) => {
          fireEvent.keyDown(cell('Lightness'), { key, shiftKey })
          return cell('Lightness').value
        }
        expect(press('ArrowUp')).toBe('55')
        expect(press('ArrowDown', true)).toBe('45')
        for (let i = 0; i < 6; i++) press('ArrowUp', true)
        expect(cell('Lightness').value).toBe('100')
        expect(three()).toEqual(['261', '51', '100'])
      })

      it('has all of its number selected by a press, wherever it is', () => {
        open('HSL')
        const input = cell('Saturation')
        const sign = within(input.closest('label')!).getByText('%')
        expect(fireEvent.mouseDown(sign)).toBe(false)
        expect(input).toHaveFocus()
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2])
        // The next one is for the caret
        expect(fireEvent.mouseDown(input)).toBe(true)
      })

      it.each([',', ' '])('moves on with "%s"', (separator) => {
        open('RGB')
        act(() => cell('Red').focus())
        type(cell('Red'), `12${separator}`)
        expect(three()).toEqual(['12', '76', '197'])
        expect(cell('Green')).toHaveFocus()
        act(() => cell('Blue').focus())
        type(cell('Blue'), `0${separator}`)
        expect(cell('Blue')).toHaveFocus()
      })

      it.each([
        ['RGB', '255, 0, 93', '#FF005D', ['255', '0', '93']],
        ['RGB', 'rgb(255 0 93)', '#FF005D', ['255', '0', '93']],
        ['RGB', '#FF005D', '#FF005D', ['255', '0', '93']],
        ['RGB', 'ff005d', '#FF005D', ['255', '0', '93']],
        ['RGB', '300 0 93.4', '#FF005D', ['255', '0', '93']],
        ['RGB', 'hsl(240deg 100% 50%)', '#0000FF', ['0', '0', '255']],
        ['HSL', '240, 100, 50', '#0000FF', ['240', '100', '50']],
        ['HSL', 'rgb(0, 0, 255)', '#0000FF', ['240', '100', '50']],
        ['HSL', '#00F', '#0000FF', ['240', '100', '50']],
        // Not a color
        ['RGB', '255, 0', undefined, ['119', '76', '197']],
        ['RGB', '1, 2, 3, 4, 5', undefined, ['119', '76', '197']],
        ['RGB', 'violet', undefined, ['119', '76', '197']],
      ])('of %s are all filled with "%s"', (format, text, value, has) => {
        const onChange = open(format)
        const input = cell(format === 'RGB' ? 'Green' : 'Saturation')
        expect(paste(input, text)).toBe(false)
        expect(onChange.mock.calls).toEqual(value ? [[value]] : [])
        expect(three()).toEqual(has)
      })

      it.each(['93', ' 45% '])('has a number alone typed, as "%s"', (text) => {
        const onChange = open('HSL')
        expect(paste(cell('Lightness'), text)).toBe(true)
        expect(onChange).not.toHaveBeenCalled()
      })

      it.each([
        ['0, 0, 255', '#0000FF80'],
        ['0, 0, 255, 25%', '#0000FF40'],
        ['0 0 255 / .25', '#0000FF40'],
        ['0, 0, 255, 200%', '#0000FF'],
        ['#0000FF40', '#0000FF40'],
        ['#00F4', '#0000FF44'],
        ['#00F', '#0000FF80'],
      ])('take the opacity of "%s", where it says so', (text, value) => {
        const onChange = open('RGB', { alpha: true, defaultValue: '#774CC580' })
        paste(cell('Red'), text)
        expect(onChange.mock.calls).toEqual([[value]])
      })

      it('do without the opacity where a color has none', () => {
        const onChange = open('RGB')
        paste(cell('Red'), '0, 0, 255, 25%')
        expect(onChange.mock.calls).toEqual([['#0000FF']])
      })

      it.each(['HEX', 'RGB', 'HSL'])(
        'has the opacity beside its bar with %s',
        (format) => {
          const onChange = open(format, { alpha: true })
          expect(cell('Opacity').value).toBe('100')
          expect(cell('Opacity').closest('label')!.textContent).toBe('%')
          type(cell('Opacity'), '50')
          expect(onChange.mock.calls).toEqual([['#774CC580']])
          expect(bar('Opacity').value).toBe('50')
          type(cell('Opacity'), '500')
          fireEvent.blur(cell('Opacity'))
          expect(cell('Opacity').value).toBe('100')
          type(cell('Opacity'), '50 ')
          paste(cell('Opacity'), '#00F')
          expect(onChange.mock.calls.at(-1)).toEqual(['#0000FF80'])
        },
      )

      it('keeps a saturation that the color does not tell', () => {
        const onChange = open('HSL', { alpha: true })
        type(cell('Lightness'), '100')
        fireEvent.blur(cell('Lightness'))
        type(cell('Saturation'), '45')
        fireEvent.blur(cell('Saturation'))
        expect(three()).toEqual(['261', '45', '100'])
        type(cell('Opacity'), '50')
        expect(three()).toEqual(['261', '45', '100'])
        turn('RGB')
        expect(three()).toEqual(['255', '255', '255'])
        turn('HSL')
        expect(three()).toEqual(['261', '45', '100'])
        type(cell('Lightness'), '50')
        expect(onChange.mock.calls.at(-1)).toEqual(['#6E46B980'])
        // Until another color is picked
        fireEvent.change(bar('Hue'), { target: { value: '0' } })
        expect(three()).toEqual(['0', '45', '50'])
      })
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
