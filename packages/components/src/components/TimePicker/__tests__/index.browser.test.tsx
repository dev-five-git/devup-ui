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
import { TimePicker, type TimePickerProps } from '../index'
import { ROW, STILL } from '../Wheel'

type Part = 'Hour' | 'Minute' | 'Second'

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const part = (name: Part) =>
  screen.getByRole<HTMLInputElement>('textbox', { name })
const half = () => screen.getByRole('button', { name: /^AM or PM/ })
const written = () =>
  [...document.querySelectorAll<HTMLElement>('[data-part]')]
    .map((of) => (of instanceof HTMLInputElement ? of.value : of.textContent))
    .join(' ')
const type = (name: Part, text: string) =>
  fireEvent.change(part(name), { target: { value: text } })
const press = (key: string, more = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...more })
const opener = () =>
  document.querySelector<HTMLElement>('[aria-haspopup="dialog"]')!
const sheet = () => screen.queryByRole('dialog', { hidden: true })
const wheel = (name: string) =>
  within(sheet()!).getByRole('spinbutton', { name })
const button = (name: string) => within(sheet()!).getByRole('button', { name })
const says = () =>
  within(sheet()!)
    .getAllByRole('spinbutton')
    .map((of) => of.getAttribute('aria-valuetext'))
    .join(' ')
const still = () => pass(STILL)
/** Moves an element there, as a browser does at the end of a scroll */
const scroll = (element: Element, top: number) => {
  element.scrollTop = top
  element.dispatchEvent(new Event('scroll'))
}
/** Turns a wheel as a finger does */
const turn = (name: string, by: number) =>
  act(() => scroll(wheel(name), wheel(name).scrollTop + by * ROW))
/** How far a scroll that was asked for gets, and how each was to go */
const scrolls = {
  behaviors: [] as (string | undefined)[],
  reach: (_from: number, to: number) => to,
}
const reduceMotion = (reduce: boolean) =>
  spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: reduce && query.includes('reduced-motion'),
        media: query,
      }) as MediaQueryList,
  )

describe('TimePicker', () => {
  let restoreScroll: () => void
  beforeEach(() => {
    jest.useFakeTimers()
    setSystemTime(new Date(2024, 10, 9, 14, 58, 41))
    scrolls.behaviors = []
    scrolls.reach = (_, to) => to
    restoreScroll = replace(
      HTMLElement.prototype,
      'scrollTo',
      function (this: Element, options?: number | ScrollToOptions) {
        const { behavior, top } = options as Required<ScrollToOptions>
        scrolls.behaviors.push(behavior)
        scroll(this, scrolls.reach(this.scrollTop, top))
      },
    )
  })
  afterEach(() => {
    restoreScroll()
    setSystemTime()
    jest.useRealTimers()
    mock.restore()
  })

  it.each<[string, TimePickerProps]>([
    ['nothing yet', {}],
    ['a time', { defaultValue: '15:43' }],
    [
      'units in Korean',
      {
        defaultValue: '15:43:11',
        labels: { hourUnit: '시', minuteUnit: '분', secondUnit: '초' },
        locale: 'ko',
        seconds: true,
        separator: 'unit',
      },
    ],
    ['the whole day', { defaultValue: '15:43', hour12: false }],
    ['nothing to do', { defaultValue: '15:43', disabled: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<TimePicker id="time" {...props} />)
    expect(container).toMatchSnapshot()
  })

  it('renders its wheels', () => {
    render(<TimePicker defaultValue="15:30" id="time" minuteStep={30} />)
    fireEvent.click(opener())
    // Hundreds of values around the one that is picked
    for (const rows of sheet()!.querySelectorAll('[role=spinbutton] > *')) {
      while (rows.children.length > 3) rows.lastChild!.remove()
    }
    expect(wheel('Hour').parentElement).toMatchSnapshot()
  })

  describe('typed', () => {
    it('moves on as each part is full, and tells the whole time', () => {
      const onChange = mock()
      render(<TimePicker onChange={onChange} seconds />)
      part('Hour').focus()
      type('Hour', '1')
      expect(part('Hour')).toHaveFocus()
      type('Hour', '15')
      expect(part('Minute')).toHaveFocus()
      type('Minute', '43')
      expect(part('Second')).toHaveFocus()
      expect(onChange).not.toHaveBeenCalled()
      type('Second', '7')
      expect(onChange.mock.calls).toEqual([['15:43:07']])
      expect(written()).toBe('03 43 07 PM')
    })

    it('goes on over a time that is there, with a digit no other can follow', () => {
      const onChange = mock()
      render(<TimePicker defaultValue="11:43" onChange={onChange} />)
      part('Hour').focus()
      type('Hour', '3')
      expect(part('Minute')).toHaveFocus()
      type('Minute', '7')
      expect(onChange.mock.calls).toEqual([['03:43'], ['03:07']])
    })

    it.each<[string, TimePickerProps, string, string]>([
      ['0 for midnight', {}, '00', '00:00'],
      ['12 for noon', {}, '12', '12:00'],
      ['15 for the afternoon', {}, '15', '15:00'],
      ['an hour of the morning', {}, '9', '09:00'],
      ['an hour of the whole day', { hour12: false }, '21', '21:00'],
      ['an hour with seconds', { seconds: true }, '9', '09:00:00'],
    ])('takes %s alone', (_, props, hour, value) => {
      const onChange = mock()
      render(<TimePicker onChange={onChange} {...props} />)
      part('Hour').focus()
      type('Hour', hour)
      expect(onChange).not.toHaveBeenCalled()
      act(() => (document.activeElement as HTMLElement).blur())
      expect(onChange.mock.calls).toEqual([[value]])
    })

    it('leaves 12 in the half that is picked', () => {
      const onChange = mock()
      render(<TimePicker defaultValue="09:05" onChange={onChange} />)
      part('Hour').focus()
      type('Hour', '1')
      type('Hour', '12')
      expect(onChange.mock.calls).toEqual([['00:05']])
    })

    it('turns the half of the day', () => {
      const onChange = mock()
      render(<TimePicker defaultValue="09:05" onChange={onChange} />)
      fireEvent.mouseDown(half())
      expect(half()).toHaveFocus()
      fireEvent.click(half())
      press('ArrowDown')
      press('p')
      press('A')
      press('x')
      expect(onChange.mock.calls).toEqual([
        ['21:05'],
        ['09:05'],
        ['21:05'],
        ['09:05'],
      ])
      expect(half()).toHaveAccessibleName('AM or PM, AM')
    })

    it('has only a hint of a half until a number is typed or it is picked', () => {
      render(<TimePicker />)
      const hint = half().className
      part('Hour').focus()
      type('Hour', '1')
      expect(half().className).not.toBe(hint)
      type('Hour', '')
      act(() => part('Hour').blur())
      expect(half().className).toBe(hint)
      half().focus()
      fireEvent.click(half())
      expect(half().className).not.toBe(hint)
      expect(written()).toBe('  PM')
      act(() => half().blur())
      expect(written()).toBe('  AM')
    })

    it.each<[string, string, 'Half' | Part, string, object, 'Half' | Part]>([
      ['to the part before', 'en', 'Minute', 'ArrowLeft', {}, 'Hour'],
      ['to the part after', 'en', 'Hour', 'ArrowRight', {}, 'Minute'],
      ['back from an empty part', 'en', 'Minute', 'Backspace', {}, 'Hour'],
      ['on to the half', 'en', 'Minute', 'ArrowRight', {}, 'Half'],
      ['back from the half', 'en', 'Half', 'Backspace', {}, 'Minute'],
      ['on from the half in Korean', 'ko', 'Half', 'ArrowRight', {}, 'Hour'],
      ['nowhere from the first part', 'en', 'Hour', 'ArrowLeft', {}, 'Hour'],
      ['nowhere from an empty part', 'en', 'Hour', ':', {}, 'Hour'],
      ['nowhere with a letter', 'en', 'Hour', 'a', {}, 'Hour'],
      [
        'nowhere with a shortcut',
        'en',
        'Hour',
        'ArrowRight',
        { ctrlKey: true },
        'Hour',
      ],
    ])('moves %s', (_, locale, from, key, more, to) => {
      render(<TimePicker locale={locale} />)
      const at = (name: 'Half' | Part) =>
        name === 'Half' ? half() : part(name)
      at(from).focus()
      press(key, more)
      expect(at(to)).toHaveFocus()
    })

    it('fills up a part that is left with a colon', () => {
      render(<TimePicker />)
      part('Hour').focus()
      type('Hour', '1')
      press(':')
      expect(part('Minute')).toHaveFocus()
      expect(written()).toBe('01  AM')
    })

    it.each<[string, TimePickerProps, Part, string, string]>([
      ['up', { defaultValue: '15:43' }, 'Hour', 'ArrowUp', '04 43 PM'],
      ['down', { defaultValue: '15:43' }, 'Minute', 'ArrowDown', '03 42 PM'],
      [
        'to the next time there is',
        { defaultValue: '15:30', minuteStep: 10 },
        'Minute',
        'ArrowUp',
        '03 40 PM',
      ],
      ['to the time it is', {}, 'Minute', 'ArrowUp', ' 58 AM'],
    ])('steps %s', (_, props, name, key, next) => {
      render(<TimePicker {...props} />)
      part(name).focus()
      press(key)
      expect(written()).toBe(next)
    })

    it('takes a time that is pasted, and leaves other text to the part', () => {
      const onChange = mock()
      render(<TimePicker onChange={onChange} />)
      const paste = (text: string) =>
        fireEvent.paste(part('Hour'), {
          clipboardData: { getData: () => text },
        })
      expect(paste('12')).toBe(true)
      expect(paste('3:43 PM')).toBe(false)
      expect(onChange).toHaveBeenCalledWith('15:43')
    })

    it.each<[string, Part, string, string]>([
      ['no such time', 'Hour', '25', 'There is no such time'],
      ['a time too late', 'Hour', '19', 'Pick a time from 9:00 AM to 6:00 PM'],
      [
        'a time between two',
        'Minute',
        '35',
        'Pick a time in steps of 10 minutes',
      ],
    ])('tells of %s, and does not take it', (_, name, digits, text) => {
      const onChange = mock()
      render(
        <form>
          <TimePicker
            defaultValue="10:30"
            max="18:00"
            min="09:00"
            minuteStep={10}
            name="time"
            onChange={onChange}
          />
        </form>,
      )
      const field = document.querySelector<HTMLInputElement>('[name="time"]')!
      part(name).focus()
      type(name, digits)
      expect(onChange).not.toHaveBeenCalled()
      // The minute may not be written yet, but a form is not sent with it
      if (name === 'Hour') expect(screen.queryByRole('alert')).toBeNull()
      expect(field.validationMessage).toBe(text)
      // Still there to be put right
      const wrong = written()
      act(() => (document.activeElement as HTMLElement).blur())
      expect(written()).toBe(wrong)
      expect(screen.getByRole('alert')).toHaveTextContent(text)
      expect(part(name)).toHaveAttribute('aria-invalid', 'true')
      expect(part(name)).toHaveAccessibleDescription(text)

      type('Hour', '')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(field.validationMessage).toBe('')
    })

    it.each<[string, TimePickerProps, [Part, string][], boolean]>([
      ['an hour there is not', {}, [['Hour', '25']], false],
      [
        'no such time, once its numbers are written',
        {},
        [
          ['Hour', '25'],
          ['Minute', '10'],
        ],
        true,
      ],
      [
        'a time too early, which may be one of the afternoon',
        { min: '13:00' },
        [
          ['Hour', '3'],
          ['Minute', '10'],
        ],
        false,
      ],
      [
        'a time too early after its half of the day',
        { locale: 'ko', min: '13:00' },
        [
          ['Hour', '3'],
          ['Minute', '10'],
        ],
        true,
      ],
      [
        'a time too early of the whole day',
        { hour12: false, min: '13:00' },
        [
          ['Hour', '3'],
          ['Minute', '10'],
        ],
        true,
      ],
      [
        'a time between two, once its minute is written',
        { minuteStep: 10 },
        [['Minute', '35']],
        true,
      ],
    ])('has it told: %s', (_, props, typing, told) => {
      render(<TimePicker {...props} />)
      part('Hour').focus()
      for (const [name, digits] of typing) {
        if (name === 'Minute' && !part('Hour').value) type('Hour', '9')
        type(name, digits)
      }
      expect(!!screen.queryByRole('alert')).toBe(told)
      // Left with it, it is told of anything
      act(() => (document.activeElement as HTMLElement).blur())
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    it('tells of a half of the day that is too early', () => {
      render(<TimePicker defaultValue="15:43" min="13:00" />)
      half().focus()
      press('a')
      expect(screen.getByRole('alert')).toHaveTextContent('Pick a time from')
      press('p')
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it.each<[string, () => void]>([
      ['only a part of one is there', () => type('Hour', '')],
      ['its owner does not take one', () => type('Hour', '11')],
    ])('brings the time back where %s', (_, change) => {
      render(<TimePicker value="15:43" />)
      part('Hour').focus()
      change()
      expect(written()).not.toBe('03 43 PM')
      act(() => (document.activeElement as HTMLElement).blur())
      expect(written()).toBe('03 43 PM')
    })

    it('is empty once all of it is gone', () => {
      const onChange = mock()
      render(<TimePicker defaultValue="15:43" onChange={onChange} />)
      type('Hour', '')
      expect(onChange).not.toHaveBeenCalled()
      type('Minute', '')
      expect(onChange.mock.calls).toEqual([['']])
      expect(opener()).toHaveTextContent('Select a time')
    })

    it('follows its owner, and the clock there is', () => {
      const { rerender } = render(<TimePicker value="15:43:11" />)
      expect(written()).toBe('03 43 PM')
      rerender(<TimePicker hour12={false} value="15:43:11" />)
      expect(written()).toBe('15 43')
      rerender(<TimePicker hour12={false} seconds value="15:43:11" />)
      expect(written()).toBe('15 43 11')
      rerender(<TimePicker value="" />)
      expect(written()).toBe('  AM')
    })

    it.each([
      ['the hour of a full field', '15:43', 'Hour'],
      ['the first number that is missing', '', 'Hour'],
    ] as const)('focuses %s from its icon', (_, value, name) => {
      render(<TimePicker defaultValue={value} />)
      fireEvent.mouseDown(document.querySelector('svg')!)
      expect(part(name)).toHaveFocus()
    })

    it.each<[string, TimePickerProps, () => Element]>([
      ['a part', {}, () => part('Minute')],
      [
        'one that is disabled',
        { disabled: true },
        () => document.querySelector('svg')!,
      ],
    ])('leaves a press on %s alone', (_, props, target) => {
      render(<TimePicker {...props} />)
      expect(fireEvent.mouseDown(target())).toBe(true)
    })
  })

  describe('turned', () => {
    const open = (props: TimePickerProps = {}) => {
      const onChange = mock()
      render(<TimePicker onChange={onChange} {...props} />)
      fireEvent.click(opener())
      return onChange
    }

    it.each<[string, TimePickerProps, string]>([
      ['the time there is', { defaultValue: '15:43' }, '3h 43m PM'],
      ['the time it is', {}, '2h 58m PM'],
      ['the closest one there is', { minuteStep: 10 }, '3h 00m PM'],
      [
        'one there is, where the time is not',
        { defaultValue: '08:07', min: '09:00' },
        '9h 00m AM',
      ],
      [
        'the whole day to the second',
        { defaultValue: '15:43:11', hour12: false, seconds: true },
        '15h 43m 11s',
      ],
      ['an hour alone', { defaultValue: '15:00', minuteStep: 90 }, '3h 00m PM'],
    ])('opens at %s', (_, props, text) => {
      open(props)
      expect(says()).toBe(text)
    })

    it('counts once it is confirmed', () => {
      const onChange = open({ defaultValue: '15:43' })
      expect(opener()).toHaveAttribute('aria-expanded', 'true')
      turn('Hour', 2)
      turn('Minute', -3)
      turn('AM or PM', -1)
      expect(says()).toBe('5h 40m AM')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([['05:40']])
      expect(opener()).toHaveTextContent('5:40 AM')
      pass(200)
      expect(sheet()).toBeNull()
      expect(opener()).toHaveAttribute('aria-expanded', 'false')
    })

    it.each<[string, () => void]>([
      ['cancelled', () => fireEvent.click(button('Cancel'))],
      ['closed', () => fireEvent.click(button('Close'))],
    ])('stays as it was where it is %s', (_, close) => {
      const onChange = open({ defaultValue: '15:43' })
      turn('Hour', 2)
      close()
      pass(200)
      expect(sheet()).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
      expect(opener()).toHaveTextContent('3:43 PM')
    })

    it('puts what was typed wrong right with the same time', () => {
      const onChange = mock()
      render(
        <TimePicker defaultValue="15:43" max="16:00" onChange={onChange} />,
      )
      part('Hour').focus()
      type('Hour', '19')
      act(() => (document.activeElement as HTMLElement).blur())
      expect(screen.getByRole('alert')).toBeInTheDocument()
      fireEvent.click(opener())
      fireEvent.click(button('Confirm'))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(written()).toBe('03 43 PM')
      expect(onChange).not.toHaveBeenCalled()
    })

    it.each<[string, TimePickerProps, string, number, string]>([
      ['11 to 12', { defaultValue: '23:43' }, 'Hour', 1, '12h 43m PM'],
      ['12 to 11', { defaultValue: '00:43' }, 'Hour', -1, '11h 43m AM'],
      ['59 to 00', { defaultValue: '15:59' }, 'Minute', 1, '3h 00m PM'],
      [
        '23 to 00',
        { defaultValue: '23:43', hour12: false },
        'Hour',
        1,
        '00h 43m',
      ],
      [
        'one second to the next',
        { defaultValue: '15:43:59', hour12: false, seconds: true },
        'Second',
        2,
        '15h 43m 01s',
      ],
    ])('goes from %s, and changes nothing else', (_, props, name, by, text) => {
      open(props)
      turn(name, by)
      still()
      expect(says()).toBe(text)
    })

    it('goes back to the middle once it is still, where it looks the same', () => {
      open({ defaultValue: '15:43' })
      const middle = wheel('Minute').scrollTop
      turn('Minute', 60)
      expect(wheel('Minute').scrollTop).toBe(middle + 60 * ROW)
      pass(STILL - 1)
      expect(wheel('Minute').scrollTop).toBe(middle + 60 * ROW)
      pass(1)
      expect(wheel('Minute').scrollTop).toBe(middle)
      expect(says()).toBe('3h 43m PM')
    })

    it.each(['touchEnd', 'touchCancel'] as const)(
      'waits for a finger that rests on it until %s',
      (end) => {
        open({ defaultValue: '10:30', min: '09:00' })
        fireEvent.touchStart(wheel('Hour'))
        turn('Hour', -3)
        pass(STILL * 5)
        expect(says()).toBe('7h 30m AM')
        fireEvent[end](wheel('Hour'))
        still()
        expect(says()).toBe('9h 00m AM')
      },
    )

    it.each([
      ['smoothly', false, 'smooth'],
      ['at once with reduced motion', true, 'instant'],
    ])('comes back to the closest time %s', (_, reduce, behavior) => {
      reduceMotion(reduce)
      const onChange = open({
        defaultValue: '10:30',
        max: '18:00',
        min: '09:00',
        minuteStep: 10,
      })
      turn('AM or PM', 1)
      expect(says()).toBe('10h 30m PM')
      scrolls.behaviors = []
      still()
      // Of the hours and the minutes
      expect(scrolls.behaviors).toEqual([behavior, behavior])
      still()
      expect(says()).toBe('6h 00m PM')
      // Closing it here would set a timer of 0ms, which Bun 1.4 can lose along with later ones
      expect(onChange).not.toHaveBeenCalled()
    })

    it('takes a time there is while it is still turning', () => {
      const onChange = open({ defaultValue: '10:30', max: '18:00' })
      turn('AM or PM', 1)
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([['18:00']])
    })

    it('does not tell what it passes on its way back', () => {
      open({ defaultValue: '10:30', min: '09:00' })
      turn('Hour', -4)
      // Halfway, as with a smooth scroll
      scrolls.reach = (from, to) => from + Math.sign(to - from) * ROW
      still()
      expect(says()).toBe('9h 00m AM')
    })

    it('stops for a finger on its way back', () => {
      open({ defaultValue: '10:30', min: '09:00' })
      turn('Hour', -4)
      scrolls.reach = (from, to) => from + Math.sign(to - from) * ROW
      still()
      const half = wheel('Hour').scrollTop
      scrolls.behaviors = []
      scrolls.reach = (_, to) => to
      fireEvent.touchStart(wheel('Hour'))
      expect(scrolls.behaviors).toEqual(['instant'])
      expect(wheel('Hour').scrollTop).toBe(half)
      // It is the finger's from there on
      turn('Hour', 3)
      expect(says()).toBe('10h 00m AM')
      // Each stops where it is touched, not where it was going
      fireEvent.touchStart(wheel('Minute'))
      expect(says()).toBe('10h 29m AM')
    })

    it('turns with a press on a value, and with keys', () => {
      open({ defaultValue: '15:43' })
      wheel('Minute').getBoundingClientRect = () => new DOMRect(0, 100, 55, 160)
      fireEvent.click(wheel('Minute'), { clientY: 235 })
      expect(says()).toBe('3h 44m PM')
      fireEvent.click(wheel('Minute'), { clientY: 180 })
      expect(says()).toBe('3h 44m PM')
      fireEvent.keyDown(wheel('Hour'), { key: 'ArrowUp' })
      fireEvent.keyDown(wheel('AM or PM'), { key: 'ArrowUp' })
      expect(says()).toBe('4h 44m PM')
      fireEvent.keyDown(wheel('AM or PM'), { key: 'ArrowDown' })
      expect(fireEvent.keyDown(wheel('Hour'), { key: 'Tab' })).toBe(true)
      expect(says()).toBe('4h 44m AM')
    })

    it('closes as it is disabled, and forgets its timers as it goes', () => {
      const { rerender, unmount } = render(<TimePicker defaultValue="15:43" />)
      fireEvent.click(opener())
      turn('Hour', 1)
      rerender(<TimePicker defaultValue="15:43" disabled />)
      pass(200)
      expect(sheet()).toBeNull()
      unmount()
      still()
    })
  })

  describe('in a form', () => {
    it('is sent, filled in and reset', () => {
      const onChange = mock()
      render(
        <form>
          <TimePicker defaultValue="15:43" name="time" onChange={onChange} />
        </form>,
      )
      const form = document.querySelector('form')!
      const field = document.querySelector<HTMLInputElement>('[name="time"]')!
      expect(new FormData(form).get('time')).toBe('15:43')
      fireEvent.change(field, { target: { value: 'noon' } })
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.change(field, { target: { value: '09:05' } })
      expect(onChange.mock.calls).toEqual([['09:05']])
      expect(written()).toBe('09 05 AM')
      fireEvent.reset(form)
      expect(written()).toBe('03 43 PM')
      expect(field.value).toBe('15:43')
    })

    it('is asked for, and shows where it is', () => {
      render(
        <form>
          <TimePicker name="time" required />
        </form>,
      )
      const field = document.querySelector<HTMLInputElement>('[name="time"]')!
      expect(field.checkValidity()).toBe(false)
      expect(part('Hour')).toHaveAttribute('aria-required', 'true')
      act(() => field.focus())
      expect(part('Hour')).toHaveFocus()
    })
  })

  it('tells what is wrong with it', () => {
    render(
      <>
        <TimePicker
          aria-describedby="hint"
          error
          errorMessage="Pick the time it leaves"
        />
        <p id="hint">Local time</p>
      </>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pick the time it leaves',
    )
    expect(opener()).toHaveAccessibleDescription(
      'Local time Pick the time it leaves',
    )
  })

  it('is named by its label, and gives its box to a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const Controlled = () => {
      const [value, setValue] = useState('15:43')
      return (
        <>
          <label htmlFor="start">Start</label>
          <TimePicker
            ref={ref}
            className="own"
            classNames={{ errorMessage: 'message', field: 'field' }}
            colors={{ primary: '#2CA353' }}
            id="start"
            onChange={setValue}
            value={value}
            width={240}
          />
        </>
      )
    }
    render(<Controlled />)
    expect(screen.getByRole('group', { name: 'Start' })).toBe(ref.current!)
    expect(ref.current).toHaveClass('own')
    expect(ref.current!.style.getPropertyValue('--timeWidth')).toBe('240px')
    expect(ref.current!.style.getPropertyValue('--primary')).toBe('#2CA353')
    expect(document.querySelector('.field')).toBeInTheDocument()
    part('Hour').focus()
    type('Hour', '16')
    expect(opener()).toHaveTextContent('4:43 PM')
  })
})
