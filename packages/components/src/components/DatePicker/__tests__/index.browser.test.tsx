import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
  setSystemTime,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render, screen, within } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { replace } from '../../../__tests__/replace'
import { stableAnimations } from '../../../__tests__/stable-animations'
import { DatePicker, type DatePickerProps } from '../index'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const part = (name: 'Year' | 'Month' | 'Day') =>
  screen.getByRole<HTMLInputElement>('textbox', { name })
const written = () =>
  (['Year', 'Month', 'Day'] as const).map((name) => part(name).value).join('-')
const type = (name: 'Year' | 'Month' | 'Day', text: string) =>
  fireEvent.change(part(name), { target: { value: text } })
/** Types a digit as a browser does, over a part that is selected or after what is in it */
const digit = (data: string, after = '') =>
  fireEvent.input(document.activeElement!, {
    data,
    inputType: 'insertText',
    target: { value: after + data },
  })
const press = (key: string, more = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...more })
const opener = () => screen.getByRole('button', { name: 'Open the calendar' })
const calendar = () => screen.queryByRole('dialog', { hidden: true })
const button = (name: string | RegExp) =>
  within(calendar()!).getByRole('button', { name })
const shown = () =>
  within(calendar()!).queryByRole('grid')?.getAttribute('aria-label')
const cell = (name: RegExp) =>
  within(calendar()!).getByRole('gridcell', { name })
const focused = () => document.activeElement?.getAttribute('aria-label')
const setMouse = (mouse: boolean) =>
  spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: mouse && query.includes('pointer: fine'),
        media: query,
      }) as MediaQueryList,
  )

describe('DatePicker', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    setSystemTime(new Date(2024, 10, 9))
    setMouse(true)
  })
  afterEach(() => {
    setSystemTime()
    jest.useRealTimers()
    mock.restore()
  })

  it.each<[string, DatePickerProps, string | undefined]>([
    ['nothing yet', {}, undefined],
    ['a day', { defaultValue: '2024-11-21' }, undefined],
    ['nothing to do', { disabled: true }, undefined],
    ['its days', { defaultValue: '2024-11-21' }, 'Open the calendar'],
  ])('renders %s', (_, props, open) => {
    const { container } = render(<DatePicker id="date" {...props} />)
    if (open) fireEvent.click(opener())
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('has another separator where it is read, and none in its value', () => {
    const onChange = mock()
    render(
      <DatePicker
        aria-label="Due"
        max="2024-12-31"
        min="2024-02-10"
        onChange={onChange}
        separator="."
      />,
    )
    const dots = screen.getAllByText('.')
    expect(dots).toHaveLength(2)
    for (const dot of dots) {
      expect(dot).toHaveClass('margin-left-0--2px--1', 'margin-right-0--2px--1')
    }
    type('Year', '2024')
    type('Month', '12')
    type('Day', '05')
    expect(onChange.mock.calls).toEqual([['2024-12-05']])
    type('Month', '01')
    act(() => part('Day').blur())
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pick a date from 2024.02.10 to 2024.12.31',
    )
  })

  describe('typed', () => {
    it('moves on as each part is full, and tells the whole date', () => {
      const onChange = mock()
      render(<DatePicker onChange={onChange} />)
      part('Year').focus()
      type('Year', '2024')
      expect(part('Month')).toHaveFocus()
      type('Month', '1')
      expect(part('Month')).toHaveFocus()
      type('Month', '12')
      expect(part('Day')).toHaveFocus()
      expect(onChange).not.toHaveBeenCalled()
      type('Day', '5')
      expect(onChange.mock.calls).toEqual([['2024-12-05']])
      expect(written()).toBe('2024-12-05')
    })

    it.each<[string, 'Year' | 'Month' | 'Day', string, object, string]>([
      [
        'to the part before from an empty one',
        'Month',
        'Backspace',
        {},
        'Year',
      ],
      ['to the part before', 'Day', 'ArrowLeft', {}, 'Month'],
      ['to the part after', 'Year', 'ArrowRight', {}, 'Month'],
      ['nowhere from the first part', 'Year', 'ArrowLeft', {}, 'Year'],
      ['nowhere from an empty part', 'Year', '-', {}, 'Year'],
      [
        'nowhere with a shortcut',
        'Year',
        'ArrowRight',
        { altKey: true },
        'Year',
      ],
      ['nowhere with a letter', 'Year', 'a', {}, 'Year'],
    ])('moves %s', (_, from, key, more, to) => {
      render(<DatePicker />)
      part(from).focus()
      press(key, more)
      expect(part(to)).toHaveFocus()
    })

    it('fills up a part that is left', () => {
      const onChange = mock()
      render(<DatePicker defaultValue="2024-11-21" onChange={onChange} />)
      part('Month').focus()
      type('Month', '1')
      expect(onChange).not.toHaveBeenCalled()
      press('-')
      expect(part('Day')).toHaveFocus()
      expect(onChange).toHaveBeenCalledWith('2024-01-21')
    })

    it('takes two digits for the year of a birthday', () => {
      const onChange = mock()
      render(<DatePicker max="2024-11-09" onChange={onChange} />)
      part('Year').focus()
      type('Year', '99')
      press('-')
      expect(part('Month')).toHaveFocus()
      type('Month', '12')
      type('Day', '31')
      expect(onChange.mock.calls).toEqual([['1999-12-31']])
    })

    it.each<[string, string, 'Year' | 'Month' | 'Day', string, string]>([
      ['up', '2024-11-21', 'Month', 'ArrowUp', '2024-12-21'],
      ['down', '2024-11-21', 'Year', 'ArrowDown', '2023-11-21'],
      ['to today where nothing is', '', 'Day', 'ArrowUp', '--09'],
    ])('steps %s', (_, value, name, key, next) => {
      render(<DatePicker defaultValue={value} />)
      part(name).focus()
      press(key)
      expect(written()).toBe(next)
    })

    it('takes a date that is pasted, and leaves other text to the part', () => {
      const onChange = mock()
      render(<DatePicker onChange={onChange} />)
      const paste = (text: string) =>
        fireEvent.paste(part('Day'), { clipboardData: { getData: () => text } })
      expect(paste('12')).toBe(true)
      expect(paste('2026. 1. 5.')).toBe(false)
      expect(onChange).toHaveBeenCalledWith('2026-01-05')
    })

    it.each<[string, DatePickerProps, string, string]>([
      ['no such day', {}, '30', 'There is no such date'],
      [
        'a day too early',
        { min: '2024-02-10', max: '2024-12-31' },
        '09',
        'Pick a date from 2024-02-10 to 2024-12-31',
      ],
      [
        'a day that cannot be picked',
        { isDateDisabled: (day) => day.endsWith('-12') },
        '12',
        'This date cannot be picked',
      ],
    ])('tells of %s, and does not take it', (_, props, day, text) => {
      const onChange = mock()
      render(
        <form>
          <DatePicker
            classNames={{ field: 'field' }}
            defaultValue="2024-02-20"
            name="date"
            onChange={onChange}
            {...props}
          />
        </form>,
      )
      const field = document.querySelector<HTMLInputElement>('[name="date"]')!
      // With focus, the line and the ring of an error stay red
      const rings = () =>
        [...document.querySelector('.field')!.classList]
          .filter((name) => name.includes('_c_focus-within'))
          .filter((name) => !name.includes('_at_media'))
          .map((name) => name.includes('--error'))
      expect(rings()).toEqual([false, false])
      part('Day').focus()
      type('Day', day)
      expect(rings()).toEqual([true, true])
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toHaveTextContent(text)
      expect(part('Day')).toHaveAttribute('aria-invalid', 'true')
      expect(part('Day')).toHaveAccessibleDescription(text)
      expect(field.validationMessage).toBe(text)

      // Still there to be put right
      act(() => part('Day').blur())
      expect(part('Day').value).toBe(day)
      type('Day', '2')
      expect(screen.queryByRole('alert')).toBeNull()
      type('Day', '21')
      expect(onChange.mock.calls).toEqual([['2024-02-21']])
      expect(field.validationMessage).toBe('')
    })

    it('goes back when it is left with a part of a date, and clears with nothing', () => {
      const onChange = mock()
      render(<DatePicker defaultValue="2024-11-21" onChange={onChange} />)
      part('Day').focus()
      type('Day', '')
      act(() => part('Day').blur())
      expect(written()).toBe('2024-11-21')

      for (const name of ['Year', 'Month', 'Day'] as const) type(name, '')
      expect(onChange.mock.calls).toEqual([['']])
      expect(written()).toBe('--')
    })
  })

  describe('typed beside its calendar', () => {
    const chosen = () =>
      within(calendar()!)
        .queryByRole('gridcell', { selected: true })
        ?.getAttribute('aria-label')
    const isOpen = () => opener().getAttribute('aria-expanded') === 'true'

    it('shows the calendar for a press, and what is typed in it', () => {
      const onChange = mock()
      render(<DatePicker defaultValue="2024-11-21" onChange={onChange} />)
      part('Year').focus()
      expect(isOpen()).toBe(false)
      fireEvent.click(part('Year'))
      expect(shown()).toBe('November 2024')
      expect(chosen()).toBe('Thursday, November 21, 2024')
      expect(part('Year')).toHaveFocus()

      type('Year', '2013')
      expect(shown()).toBe('November 2013')
      expect(part('Month')).toHaveFocus()
      // `2` is February at once, over a month of two digits
      digit('2')
      expect(shown()).toBe('February 2013')
      expect(part('Day')).toHaveFocus()
      digit('2')
      expect(chosen()).toBe('Thursday, February 21, 2013')
      digit('2', '2')
      expect(chosen()).toBe('Friday, February 22, 2013')
      expect(part('Day')).toHaveFocus()
      expect(onChange.mock.calls.at(-1)).toEqual(['2013-02-22'])

      // There is no room for another digit, which starts the day over
      digit('5', '22')
      expect(written()).toBe('2013-02-05')
      expect(chosen()).toBe('Tuesday, February 5, 2013')
    })

    it('shows as much as is written, within the days there are to pick', () => {
      render(<DatePicker max="2024-12-31" min="2012-03-10" />)
      part('Year').focus()
      digit('2')
      expect(shown()).toBe('November 2024')
      type('Year', '2012')
      expect(shown()).toBe('November 2012')
      digit('2')
      expect(shown()).toBe('March 2012')
      expect(chosen()).toBeUndefined()
      expect(written()).toBe('2012-02-')
    })

    it('goes back from a list of months to the days that are typed', () => {
      render(<DatePicker defaultValue="2024-11-21" />)
      fireEvent.click(part('Month'))
      fireEvent.click(button('Month, Nov'))
      expect(shown()).toBeUndefined()
      part('Month').focus()
      digit('3')
      expect(shown()).toBe('March 2024')
      expect(part('Day')).toHaveFocus()

      // Someone who picks in the calendar goes on there
      fireEvent.click(button('Month, Mar'))
      fireEvent.click(within(calendar()!).getByRole('option', { name: 'May' }))
      expect(focused()).toBe('Tuesday, May 21, 2024')
      press('ArrowRight')
      expect(focused()).toBe('Wednesday, May 22, 2024')
      fireEvent.click(cell(/May 22,/))
      expect(written()).toBe('2024-05-22')
      expect(opener()).toHaveFocus()
    })

    it('leaves focus in the field after a key at the last day there is', () => {
      render(<DatePicker defaultValue="2024-11-21" max="2024-11-21" />)
      fireEvent.click(opener())
      press('ArrowRight')
      part('Month').focus()
      digit('3')
      expect(part('Day')).toHaveFocus()
      expect(shown()).toBe('March 2024')
    })

    it('stays closed for keys after Escape, until it is pressed or left', () => {
      render(
        <>
          <DatePicker defaultValue="2024-11-21" />
          <button>After</button>
        </>,
      )
      fireEvent.click(part('Month'))
      part('Month').focus()
      press('Escape')
      expect(isOpen()).toBe(false)
      expect(part('Month')).toHaveFocus()
      digit('3')
      expect(isOpen()).toBe(false)
      fireEvent.click(part('Day'))
      expect(isOpen()).toBe(true)
      press('Escape')
      act(() => screen.getByText('After').focus())
      part('Day').focus()
      press('ArrowUp')
      expect(isOpen()).toBe(true)
      expect(chosen()).toBe('Friday, March 22, 2024')
    })

    it('is out of the way of Tab, and of its button', () => {
      render(<DatePicker defaultValue="2024-11-21" />)
      fireEvent.click(part('Month'))
      part('Month').focus()
      press('Tab')
      expect(isOpen()).toBe(true)
      part('Day').focus()
      press('Tab', { shiftKey: true })
      expect(isOpen()).toBe(true)
      expect(calendar()).not.toHaveAttribute('inert')
      press('Tab')
      expect(isOpen()).toBe(false)
      expect(calendar()).toHaveAttribute('inert')

      fireEvent.click(part('Day'))
      expect(calendar()).not.toHaveAttribute('inert')
      fireEvent.click(opener())
      expect(isOpen()).toBe(false)

      // One that was opened to pick in stays
      fireEvent.click(opener())
      part('Day').focus()
      press('Tab')
      expect(isOpen()).toBe(true)
    })

    it('tells nothing of a date that is on its way to another one', () => {
      const onChange = mock()
      render(
        <form>
          <DatePicker
            classNames={{ field: 'field' }}
            defaultValue="2024-10-31"
            name="date"
            onChange={onChange}
          />
        </form>,
      )
      const red = () =>
        document.querySelector('.field')!.className.includes('--error') ||
        part('Day').hasAttribute('aria-invalid')
      fireEvent.click(part('Month'))
      part('Month').focus()
      digit('2')
      expect(written()).toBe('2024-02-31')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(red()).toBe(false)
      expect(onChange).not.toHaveBeenCalled()
      // A form is not sent with it all the same
      expect(
        document.querySelector<HTMLInputElement>('[name="date"]')!
          .validationMessage,
      ).toBe('There is no such date')
      digit('3')
      digit('1', '3')
      expect(screen.getByRole('alert')).toHaveTextContent('no such date')
      expect(red()).toBe(true)
      // Gone as soon as it is right
      digit('5', '31')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(onChange.mock.calls).toEqual([['2024-02-05']])
    })

    it.each<[string, () => void, boolean]>([
      ['with a key', () => act(() => screen.getByText('After').focus()), true],
      [
        'for the calendar',
        () => {
          fireEvent.pointerDown(button('Next month'))
          act(() => button('Next month').focus())
          fireEvent.pointerUp(button('Next month'))
        },
        false,
      ],
    ])('tells of a date that is left %s', (_, leave, told) => {
      render(
        <>
          <DatePicker defaultValue="2024-10-31" />
          <button>After</button>
        </>,
      )
      fireEvent.click(part('Month'))
      part('Month').focus()
      digit('2')
      leave()
      pass(10)
      expect(!!screen.queryByRole('alert')).toBe(told)
    })

    it('tells of a date once a press elsewhere is over, which it does not move', () => {
      const { unmount } = render(
        <>
          <DatePicker defaultValue="2024-10-31" />
          <button>After</button>
        </>,
      )
      const after = screen.getByText('After')
      const leave = () => {
        part('Month').focus()
        digit('2')
        fireEvent.pointerDown(after)
        act(() => after.focus())
        expect(screen.queryByRole('alert')).toBeNull()
        fireEvent.pointerUp(after)
        fireEvent.click(after)
        expect(screen.queryByRole('alert')).toBeNull()
      }
      leave()
      pass(10)
      expect(screen.getByRole('alert')).toHaveTextContent('no such date')
      leave()
      unmount()
      pass(10)
    })

    it('is under the message about what is typed', () => {
      render(<DatePicker defaultValue="2024-02-20" />)
      part('Day').focus()
      type('Day', '31')
      expect(shown()).toBe('February 2024')
      expect(chosen()).toBe('Tuesday, February 20, 2024')
      expect(screen.getByRole('alert').nextElementSibling).toBe(calendar())
    })

    it.each<[string, DatePickerProps, boolean]>([
      ['with a finger', {}, false],
      ['where there is nothing to do', { disabled: true }, true],
    ])('does not open %s', (_, props, mouse) => {
      setMouse(mouse)
      render(<DatePicker defaultValue="2024-11-21" {...props} />)
      fireEvent.click(part('Year'))
      type('Year', '2013')
      expect(isOpen()).toBe(false)
    })
  })

  describe('picked', () => {
    it('opens on today, or on the day there is, and gives focus back', () => {
      const onChange = mock()
      render(<DatePicker onChange={onChange} />)
      fireEvent.click(opener())
      expect(opener()).toHaveAttribute('aria-expanded', 'true')
      expect(shown()).toBe('November 2024')
      expect(focused()).toBe('Saturday, November 9, 2024')
      expect(document.activeElement).toHaveAttribute('aria-current', 'date')
      expect(within(calendar()!).getAllByRole('row')).toHaveLength(7)

      fireEvent.click(cell(/November 12,/))
      expect(onChange.mock.calls).toEqual([['2024-11-12']])
      expect(written()).toBe('2024-11-12')
      expect(opener()).toHaveFocus()
      expect(calendar()).toBeInTheDocument()
      pass(150)
      expect(calendar()).toBeNull()

      fireEvent.click(opener())
      expect(focused()).toBe('Tuesday, November 12, 2024')
      expect(document.activeElement).toHaveAttribute('aria-selected', 'true')
      fireEvent.click(cell(/November 12,/))
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['ArrowLeft', {}, 'Wednesday, November 20, 2024'],
      ['ArrowRight', {}, 'Friday, November 22, 2024'],
      ['ArrowUp', {}, 'Thursday, November 14, 2024'],
      ['ArrowDown', {}, 'Thursday, November 28, 2024'],
      ['Home', {}, 'Sunday, November 17, 2024'],
      ['End', {}, 'Saturday, November 23, 2024'],
      ['PageUp', {}, 'Monday, October 21, 2024'],
      ['PageDown', {}, 'Saturday, December 21, 2024'],
      ['PageUp', { shiftKey: true }, 'Tuesday, November 21, 2023'],
      ['PageDown', { shiftKey: true }, 'Friday, November 21, 2025'],
      ['a', {}, 'Thursday, November 21, 2024'],
    ])('moves over days with %s %p', (key, more, name) => {
      render(<DatePicker defaultValue="2024-11-21" />)
      fireEvent.click(opener())
      press(key, more)
      expect(focused()).toBe(name)
    })

    it('turns to other months, as far as there are days to pick', () => {
      render(
        <DatePicker
          defaultValue="2024-11-21"
          max="2024-12-10"
          min="2024-10-25"
        />,
      )
      fireEvent.click(opener())
      const [previous, next] = [button('Previous month'), button('Next month')]
      next.focus()
      fireEvent.click(next)
      expect(shown()).toBe('December 2024')
      expect(next).toBeDisabled()
      fireEvent.click(previous)
      fireEvent.click(previous)
      expect(shown()).toBe('October 2024')
      expect(previous).toBeDisabled()
      expect(cell(/October 24,/)).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(cell(/October 24,/))
      expect(written()).toBe('2024-11-21')

      // A day of the next month, at the end of this one
      fireEvent.click(cell(/November 2,/))
      expect(written()).toBe('2024-11-02')
    })

    it('gets to another year and another month', () => {
      render(
        <DatePicker
          defaultValue="2024-02-29"
          max="2026-06-30"
          min="2020-03-01"
        />,
      )
      fireEvent.click(opener())
      const list = () => within(calendar()!).getByRole('listbox')
      const option = (name: string) =>
        within(calendar()!).getByRole('option', { name })

      fireEvent.click(button('Year, 2024'))
      expect(button('Next month')).toBeDisabled()
      expect([...list().children].map((year) => year.textContent)).toEqual([
        '2020',
        '2021',
        '2022',
        '2023',
        '2024',
        '2025',
        '2026',
      ])
      expect(option('2024')).toHaveFocus()
      press('ArrowDown')
      expect(option('2025')).toHaveFocus()
      press('PageUp')
      expect(option('2020')).toHaveFocus()
      press('Tab')
      expect(option('2020')).toHaveFocus()
      fireEvent.click(option('2025'))
      expect(shown()).toBe('February 2025')
      expect(focused()).toBe('Friday, February 28, 2025')

      fireEvent.click(button('Month, Feb'))
      expect(option('Feb')).toHaveFocus()
      press('ArrowDown')
      expect(option('May')).toHaveFocus()
      press('Enter')
      expect(option('May')).toHaveFocus()
      fireEvent.click(option('May'))
      expect(shown()).toBe('May 2025')

      fireEvent.click(button('Year, 2025'))
      fireEvent.click(option('2026'))
      fireEvent.click(button('Month, May'))
      expect(option('Jul')).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(option('Jul'))
      expect(shown()).toBeUndefined()
      // Pressed again, it goes back
      fireEvent.click(button('Month, May'))
      expect(shown()).toBe('May 2026')
    })

    it.each<[string, () => void, boolean]>([
      ['Escape', () => press('Escape'), true],
      ['its button', () => fireEvent.click(opener()), false],
      ['a press outside', () => fireEvent.pointerDown(document.body), false],
      ['focus elsewhere', () => screen.getByText('After').focus(), false],
    ])('closes without a choice by %s', (_, act_, back) => {
      const onChange = mock()
      const onKeyDown = mock()
      render(
        <div onKeyDown={onKeyDown}>
          <DatePicker onChange={onChange} />
          <button>After</button>
        </div>,
      )
      fireEvent.click(opener())
      fireEvent.pointerDown(cell(/November 12,/))
      press('Shift')
      onKeyDown.mockClear()
      expect(opener()).toHaveAttribute('aria-expanded', 'true')
      act(act_)
      expect(opener()).toHaveAttribute('aria-expanded', 'false')
      expect(onKeyDown).not.toHaveBeenCalled()
      if (back) expect(opener()).toHaveFocus()
      expect(onChange).not.toHaveBeenCalled()
      pass(150)
      expect(calendar()).toBeNull()
    })

    it('names days and months in a language, from a day of the week', () => {
      render(<DatePicker defaultValue="2024-11-21" locale="ko" weekStart={1} />)
      fireEvent.click(opener())
      expect(button(/2024년/)).toHaveTextContent('2024년')
      expect(button(/11월/)).toHaveTextContent('11월')
      expect(
        within(calendar()!)
          .getAllByRole('columnheader')
          .map((day) => day.textContent)
          .join(''),
      ).toBe('월화수목금토일')
      press('Home')
      expect(document.activeElement).toHaveTextContent('18')
    })
  })

  describe('with a finger', () => {
    beforeEach(() => {
      setMouse(false)
    })

    it('counts a day once it is confirmed', () => {
      const onChange = mock()
      render(<DatePicker onChange={onChange} />)
      fireEvent.click(opener())
      expect(button('Confirm')).toBeDisabled()
      fireEvent.click(cell(/November 12,/))
      expect(onChange).not.toHaveBeenCalled()
      expect(cell(/November 12,/)).toHaveAttribute('aria-selected', 'true')
      fireEvent.click(button('Cancel'))
      expect(opener()).toHaveFocus()
      expect(written()).toBe('--')

      fireEvent.click(opener())
      expect(button('Confirm')).toBeDisabled()
      fireEvent.click(cell(/December 1,/))
      expect(shown()).toBe('December 2024')
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([['2024-12-01']])
    })

    it('strikes a day that cannot be picked, and none of another month that can', () => {
      render(
        <DatePicker
          defaultValue="2024-11-21"
          isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
        />,
      )
      fireEvent.click(opener())
      const struck = (name: RegExp) =>
        cell(name).className.includes('line-through')
      expect(struck(/November 23,/)).toBe(true)
      expect(struck(/November 22,/)).toBe(false)
      expect(struck(/October 27,/)).toBe(true)
      expect(struck(/October 28,/)).toBe(false)
      expect(cell(/October 28,/).className).toContain('--inputPlaceholder')
    })

    it('turns years like a wheel, and months at once', () => {
      const scrollTo = mock()
      const restore = replace(HTMLElement.prototype, 'scrollTo', scrollTo)
      render(<DatePicker defaultValue="2024-11-21" />)
      fireEvent.click(opener())
      fireEvent.click(button('Year, 2024'))
      const wheel = within(calendar()!).getByRole('listbox')
      const turn = (scrollTop: number) => {
        Object.defineProperty(wheel, 'scrollTop', {
          configurable: true,
          value: scrollTop,
        })
        fireEvent.scroll(wheel)
        return within(wheel).getByRole('option', { selected: true }).textContent
      }
      expect(turn(50 * 48 + 15)).toBe('1950')
      expect(turn(-30)).toBe('1900')
      expect(turn(99_999)).toBe('2100')
      fireEvent.click(button('Back'))
      expect(shown()).toBe('November 2024')

      fireEvent.click(button('Year, 2024'))
      scrollTo.mockClear()
      fireEvent.click(within(calendar()!).getByRole('option', { name: '2030' }))
      expect(scrollTo.mock.calls[0]?.[0]).toMatchObject({ behavior: 'smooth' })
      expect(shown()).toBeUndefined()
      fireEvent.scroll(within(calendar()!).getByRole('listbox'), {
        target: { scrollTop: 130 * 48 },
      })
      fireEvent.click(button('Confirm'))
      expect(shown()).toBe('November 2030')

      fireEvent.click(button('Month, Nov'))
      expect(within(calendar()!).queryByText('Confirm')).toBeNull()
      fireEvent.click(within(calendar()!).getByRole('option', { name: 'Jan' }))
      expect(shown()).toBe('January 2030')
      fireEvent.click(button('Confirm'))
      // Another month is not another day
      expect(written()).toBe('2024-11-21')
      restore()
    })
  })

  it('leaves its value to an owner', () => {
    function Owner() {
      const [value, setValue] = useState('2024-11-21')
      return (
        <>
          <DatePicker
            onChange={(next) => next < '2025' && setValue(next)}
            value={value}
          />
          <button onClick={() => setValue('2024-01-01')}>First</button>
        </>
      )
    }
    render(<Owner />)
    fireEvent.click(screen.getByText('First'))
    expect(written()).toBe('2024-01-01')
    part('Year').focus()
    type('Year', '2025')
    act(() => (document.activeElement as HTMLElement).blur())
    expect(written()).toBe('2024-01-01')
  })

  it('is sent, asked for and reset with a form, and named by a label', () => {
    render(
      <form>
        <label htmlFor="birthday">Birthday</label>
        <DatePicker
          defaultValue="2024-11-21"
          id="birthday"
          name="birthday"
          required
        />
      </form>,
    )
    const form = document.querySelector('form')!
    const field = form.querySelector<HTMLInputElement>('[name="birthday"]')!
    expect(screen.getByRole('group', { name: 'Birthday' })).toContainElement(
      part('Year'),
    )
    expect(field.required).toBe(true)
    field.focus()
    expect(part('Year')).toHaveFocus()
    type('Day', '05')
    expect([...new FormData(form).entries()]).toEqual([
      ['birthday', '2024-11-05'],
    ])
    // As the browser fills it in
    fireEvent.change(field, { target: { value: '2020-01-02' } })
    fireEvent.change(field, { target: { value: '1/2/2020' } })
    expect(written()).toBe('2020-01-02')
    act(() => form.reset())
    expect(written()).toBe('2024-11-21')
  })

  it('closes when it is disabled, and does not open', () => {
    const { rerender } = render(<DatePicker />)
    fireEvent.click(opener())
    rerender(<DatePicker disabled />)
    rerender(<DatePicker />)
    expect(opener()).toHaveAttribute('aria-expanded', 'false')
    rerender(<DatePicker disabled />)
    expect(opener()).toBeDisabled()
    expect(part('Year')).toBeDisabled()
  })

  it('goes to its first part on a press beside the parts', () => {
    const { container } = render(<DatePicker classNames={{ field: 'field' }} />)
    const field = container.querySelector('.field')!
    fireEvent.mouseDown(part('Day'))
    expect(part('Year')).not.toHaveFocus()
    fireEvent.mouseDown(field)
    expect(part('Year')).toHaveFocus()
  })

  it('goes above everything in a card that cuts it off, within the screen', () => {
    const rect = spyOn(
      HTMLElement.prototype,
      'getBoundingClientRect',
    ).mockReturnValue(new DOMRect(900, 700, 300, 50))
    const own = [
      'scrollHeight',
      'offsetWidth',
      'clientHeight',
      'clientWidth',
    ].map(
      (name) =>
        [
          name,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
        ] as const,
    )
    for (const [name, value] of [
      ['scrollHeight', 339],
      ['offsetWidth', 300],
      ['clientHeight', 768],
      ['clientWidth', 1100],
    ] as const) {
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        value,
      })
    }
    render(
      <div style={{ overflowX: 'hidden', overflowY: 'hidden' }}>
        <DatePicker />
      </div>,
    )
    fireEvent.click(opener())
    expect(calendar()).toHaveAttribute('data-side', 'top')
    expect(calendar()?.style.position).toBe('fixed')
    expect(calendar()?.style.bottom).toBe('72px')
    expect(calendar()?.style.left).toBe('792px')
    rect.mockReturnValue(new DOMRect(0, 10, 300, 50))
    act(() => window.dispatchEvent(new Event('resize')))
    expect(calendar()?.style.top).toBe('64px')
    for (const [name, descriptor] of own) {
      if (descriptor) {
        Object.defineProperty(HTMLElement.prototype, name, descriptor)
      } else Reflect.deleteProperty(HTMLElement.prototype, name)
    }
  })

  it('takes an error, words, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const colors = {
      active: 'plum',
      background: 'ivory',
      border: 'gray',
      caption: 'tan',
      error: 'red',
      icon: 'pink',
      inputBackground: 'white',
      inputDisabledBackground: 'silver',
      inputDisabledText: 'khaki',
      inputPlaceholder: 'beige',
      primary: 'blue',
      primary20: 'navy',
      primaryBackground: 'azure',
      primaryFocus: 'teal',
      text: 'black',
    }
    render(
      <DatePicker
        ref={ref}
        aria-label="예약일"
        className="own"
        classNames={{
          calendar: 'calendar',
          day: 'day',
          errorMessage: 'message',
          field: 'field',
        }}
        colors={colors}
        data-testid="date"
        error
        errorMessage="날짜를 골라 주세요"
        labels={{ open: '달력 열기', year: '연도' }}
        width={300}
      />,
    )
    const root = screen.getByRole('group', { name: '예약일' })
    expect(ref.current).toBe(root)
    expect(root).toHaveClass('own')
    expect(root).toHaveAttribute('data-testid', 'date')
    expect(screen.getByRole('alert')).toHaveClass('message')
    expect(
      screen.getByRole('textbox', { name: '연도' }),
    ).toHaveAccessibleDescription('날짜를 골라 주세요')
    fireEvent.click(screen.getByRole('button', { name: '달력 열기' }))
    expect(calendar()).toHaveClass('calendar')
    expect(root.querySelectorAll('.day')).toHaveLength(42)
    const style = root.getAttribute('style')
    for (const color of [...Object.values(colors), '300px']) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
