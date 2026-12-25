import type { DevupThemeTypography } from '@devup-ui/react'
import { afterEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, userEvent } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { Textarea } from '../../Textarea'
import { Input } from '../index'

const classes = (element: Element | null, name: string) =>
  [...element!.classList].filter((item) => item.startsWith(name))

describe('Input accessible name and description', () => {
  it('takes its name from an associated label, not from a forced label', () => {
    const { container } = render(
      <>
        <label htmlFor="email">Email</label>
        <Input id="email" />
      </>,
    )
    const input = container.querySelector('input')!

    expect(input).not.toHaveAttribute('aria-label')
    expect(input.labels?.[0]?.textContent).toBe('Email')
  })

  it('marks an error and describes the control with its message', () => {
    const { container } = render(
      <Input
        aria-describedby="hint"
        error
        errorMessage="Too short"
        id="name"
      />,
    )
    const input = container.querySelector('input')!
    const message = container.querySelector('[role=alert]')!

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(message.textContent).toBe('Too short')
    expect(input.getAttribute('aria-describedby')?.split(' ')).toEqual([
      'hint',
      message.id,
    ])
    expect(message.id).toBe('name-error')
  })

  it('gives an input without an id a stable message id', () => {
    const { container } = render(<Input error errorMessage="Required" />)
    const input = container.querySelector('input')!
    const message = container.querySelector('[role=alert]')!

    expect(message.id).not.toBe('')
    expect(input).toHaveAttribute('aria-describedby', message.id)
  })

  it('claims nothing without an error', () => {
    const { container } = render(<Input errorMessage="Too short" />)
    const input = container.querySelector('input')!

    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
    expect(container.querySelector('[role=alert]')).toBeNull()
  })

  it('hides a decorative icon from assistive technology', () => {
    const { container } = render(<Input icon={<svg />} />)

    expect(container.querySelector('[aria-hidden=true]')).toBeInTheDocument()
  })
})

describe('Input clear', () => {
  it('clears with a real change event the owner of a controlled input can use', async () => {
    const seen: { type: string; value: string; target: EventTarget | null }[] =
      []
    const onClear = mock()
    function Controlled() {
      const [value, setValue] = useState('hello')
      return (
        <Input
          name="q"
          onChange={(e) => {
            seen.push({
              type: e.type,
              value: e.currentTarget.value,
              target: e.target,
            })
            setValue(e.target.value)
          }}
          onClear={onClear}
          value={value}
        />
      )
    }
    const { container } = render(<Controlled />)
    const input = container.querySelector('input')!

    await userEvent.click(container.querySelector('button')!)

    expect(input.value).toBe('')
    expect(seen).toEqual([{ type: 'change', value: '', target: input }])
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(input)
    expect(container.querySelector('button')).toBeNull()
  })

  it('does not clear a controlled input whose owner keeps the value', async () => {
    const { container } = render(<Input onChange={() => {}} value="kept" />)

    await userEvent.click(container.querySelector('button')!)

    expect(container.querySelector('input')!.value).toBe('kept')
  })

  it('clears an uncontrolled input and tells the owner of the change', async () => {
    const onChange = mock()
    const { container } = render(
      <Input defaultValue="typed" onChange={onChange} />,
    )

    await userEvent.click(container.querySelector('button')!)

    expect(container.querySelector('input')!.value).toBe('')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].target.value).toBe('')
  })

  it('reports typing as it did', () => {
    const onChange = mock()
    const { container } = render(<Input onChange={onChange} />)

    fireEvent.change(container.querySelector('input')!, {
      target: { value: 'a' },
    })

    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('hands the input to both the ref of the caller and the clear button', () => {
    const ref = createRef<HTMLInputElement>()
    const { container } = render(<Input ref={ref} defaultValue="x" />)

    expect(ref.current).toBe(container.querySelector('input'))
  })

  it('still reports the clear of an input that is not mounted yet by the owner', () => {
    const onClear = mock()
    const { container } = render(<Input defaultValue="x" onClear={onClear} />)

    fireEvent.click(container.querySelector('button')!)

    expect(onClear).toHaveBeenCalledTimes(1)
  })
})

describe('Textarea accessible name and description', () => {
  it('takes its name from an associated label, not from a forced label', () => {
    const { container } = render(
      <>
        <label htmlFor="bio">Bio</label>
        <Textarea id="bio" />
      </>,
    )
    const textarea = container.querySelector('textarea')!

    expect(textarea).not.toHaveAttribute('aria-label')
    expect(textarea.labels?.[0]?.textContent).toBe('Bio')
  })

  it('marks an error and describes the control with its message', () => {
    const { container } = render(
      <Textarea
        aria-describedby="hint"
        error
        errorMessage="Too long"
        id="bio"
      />,
    )
    const textarea = container.querySelector('textarea')!
    const message = container.querySelector('[role=alert]')!

    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea.getAttribute('aria-describedby')?.split(' ')).toEqual([
      'hint',
      'bio-error',
    ])
    expect(message.id).toBe('bio-error')
    expect(message.textContent).toBe('Too long')
  })

  it('claims nothing without an error, and gives its own message id otherwise', () => {
    const quiet = render(<Textarea errorMessage="Too long" />)
    expect(quiet.container.querySelector('textarea')).not.toHaveAttribute(
      'aria-describedby',
    )

    const loud = render(<Textarea error errorMessage="Too long" />)
    expect(
      loud.container
        .querySelector('textarea')
        ?.getAttribute('aria-describedby'),
    ).toBe(loud.container.querySelector('[role=alert]')?.id)
  })
})

describe('Input looks', () => {
  it.each([
    [undefined, 'Clear'],
    [{ clear: '지우기' }, '지우기'],
  ])('names its clear button with %p', (labels, name) => {
    const { getByRole } = render(<Input defaultValue="a" labels={labels} />)
    expect(getByRole('button')).toHaveAccessibleName(name)
  })

  // A larger one on iPhones and iPads, where placeholders stay as they are
  it.each([
    [undefined, 2, 1],
    ['inlineLabelS', 0, 0],
  ])(
    'sets its own size of text with the typography %p',
    (typography, sizes, placeholders) => {
      const { getByRole } = render(
        <Input typography={typography as keyof DevupThemeTypography} />,
      )
      const field = getByRole('textbox')
      expect(
        classes(field, 'font-size-').filter(
          (item) => !/placeholder/.test(item),
        ),
      ).toHaveLength(sizes)
      expect(
        classes(field, 'font-size-').filter((item) => /placeholder/.test(item)),
      ).toHaveLength(placeholders)
    },
  )

  it.each([
    ['nothing in it', { placeholder: 'Name' }, false],
    ['a text', { defaultValue: 'a' }, true],
    ['a text it keeps', { allowClear: false, defaultValue: 'a' }, false],
    ['a text that is read', { defaultValue: 'a', readOnly: true }, false],
  ])('has room for its clear button with %s: %p', (_, props, room) => {
    const { getByRole } = render(<Input {...props} />)
    expect(classes(getByRole('textbox'), 'padding-right-')[0]).toContain(
      room ? '35px' : '11px',
    )
  })

  it.each([
    [undefined, false, 0],
    ['ivory', false, 1],
    ['ivory', true, 0],
  ])(
    'has the background %p with focus, with an error of %p',
    (primaryBackground, error, count) => {
      const { getByRole } = render(
        <Input colors={{ primaryBackground }} error={error} />,
      )
      expect(
        classes(getByRole('textbox'), 'background-').filter((item) =>
          item.includes('_focus'),
        ),
      ).toHaveLength(count)
    },
  )

  // What the theme has for focus belongs to its own primary color
  it.each([
    [{ primary: 'green' }, 'initial'],
    [{ primary: 'green', primaryFocus: 'lime' }, 'lime'],
    [undefined, ''],
  ])('has a ring with focus after the colors %p', (colors, ring) => {
    const { container } = render(<Input colors={colors} />)
    expect(
      (container.firstElementChild as HTMLElement).style.getPropertyValue(
        '--primaryFocus',
      ),
    ).toBe(ring)
  })

  it('has its clear button where the field ends, not where what is around it does', () => {
    const { getByRole } = render(<Input defaultValue="a" end={<b>km</b>} />)
    const place = getByRole('button').parentElement!
    expect(place.previousElementSibling).toBe(getByRole('textbox'))
    expect(place).toContainElement(document.querySelector('b'))
    expect(place).toHaveClass('width-0-0--1')
  })

  it('has its clear button where the field ends, not where what is around it does', () => {
    const { getByRole } = render(<Input defaultValue="a" end={<b>km</b>} />)
    const place = getByRole('button').parentElement!
    expect(place.previousElementSibling).toBe(getByRole('textbox'))
    expect(place).toContainElement(document.querySelector('b'))
    expect(place).toHaveClass('width-0-0--1')
  })

  it('has its message after the field, not over what is under it', () => {
    const { container, getByRole } = render(
      <Input error errorMessage="Wrong" />,
    )
    const message = getByRole('alert')
    expect(message.parentElement).toBe(container.firstElementChild as Element)
    expect(message.previousElementSibling).toContainElement(
      getByRole('textbox'),
    )
    expect(classes(message, 'position-')).toEqual([])
  })

  it.each([
    [undefined, ''],
    [300, '300px'],
    ['100%', '100%'],
  ])('is as wide as %p', (width, value) => {
    const { container, getByRole } = render(<Input width={width} />)
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--inputWidth')).toBe(value)
    expect(classes(getByRole('textbox'), 'width-0-100_pc_').length).toBe(
      width === undefined ? 0 : 1,
    )
    expect(getByRole('textbox')).not.toHaveAttribute('width')
  })
})

describe('Input with something at its end', () => {
  const own = globalThis.ResizeObserver
  afterEach(() => {
    globalThis.ResizeObserver = own
    mock.restore()
  })

  it.each([[true], [false]])(
    'ends its text before what is at its end, and sees it change: %p',
    (observes) => {
      const disconnect = mock()
      let resize = () => {}
      let wide = 66
      const before = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        'offsetWidth',
      )
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get: () => wide,
      })
      globalThis.ResizeObserver = (observes
        ? class {
            constructor(callback: () => void) {
              resize = callback
            }
            observe = mock()
            disconnect = disconnect
          }
        : undefined) as unknown as typeof ResizeObserver
      try {
        const { container, rerender } = render(<Input end={<b>km</b>} />)
        const end = () =>
          (container.firstElementChild as HTMLElement).style.getPropertyValue(
            '--inputEnd',
          )
        expect(end()).toBe('66px')
        wide = 90
        act(() => resize())
        expect(end()).toBe(observes ? '90px' : '66px')
        rerender(<Input />)
        expect(end()).toBe('0px')
        expect(disconnect).toHaveBeenCalledTimes(observes ? 1 : 0)
      } finally {
        if (before)
          Object.defineProperty(HTMLElement.prototype, 'offsetWidth', before)
        else Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
      }
    },
  )

  it('ends words where those of the field do, and leaves the room to anything else', () => {
    const { container, rerender } = render(<Input end="km" />)
    const place = () =>
      container.querySelector('input')!.nextElementSibling!
        .lastElementChild as HTMLElement
    expect(place().textContent).toBe('km')
    expect(classes(place(), 'padding-right-')).toHaveLength(1)
    rerender(<Input end={<button type="button">Show</button>} />)
    expect(classes(place(), 'padding-right-')).toEqual([])
  })

  it('lets a press through to the field, but not one on a control', () => {
    const { container } = render(<Input end="km" />)
    const place =
      container.querySelector('input')!.nextElementSibling!.lastElementChild!
    expect(place).toHaveClass('pointer-events-0-none--1')
    expect(
      classes(place, 'pointer-events-0-auto-').length,
    ).toBeGreaterThanOrEqual(1)
  })

  it('has the class name it is given, and the color of a disabled field', () => {
    const { container, rerender } = render(
      <Input classNames={{ end: 'unit' }} end="km" />,
    )
    const place = () => container.querySelector('.unit')!
    const [enabled] = classes(place(), 'color-')
    rerender(<Input classNames={{ end: 'unit' }} disabled end="km" />)
    const [disabled] = classes(place(), 'color-')
    expect(enabled).toBeTruthy()
    expect(disabled).toBeTruthy()
    expect(disabled).not.toBe(enabled)
  })
})
