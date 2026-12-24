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
import { type Period, PeriodPicker, type PeriodPickerProps } from '../index'

type Side = 'Start' | 'End'
type Part = 'Year' | 'Month' | 'Day'

const STAY: Period = { end: '2024-11-12', start: '2024-10-30' }
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const part = (side: Side, name: Part) =>
  within(screen.getByRole('group', { name: side })).getByRole<HTMLInputElement>(
    'textbox',
    { name },
  )
const written = () =>
  (['Start', 'End'] as const)
    .map((side) =>
      (['Year', 'Month', 'Day'] as const)
        .map((name) => part(side, name).value)
        .join('-'),
    )
    .join(' ~ ')
const type = (side: Side, name: Part, text: string) =>
  fireEvent.change(part(side, name), { target: { value: text } })
/** Types a day part by part, from the first one */
const typeDay = (side: Side, day: string) => {
  part(side, 'Year').focus()
  const [year = '', month = '', date = ''] = day.split('-')
  type(side, 'Year', year)
  type(side, 'Month', month)
  // Shorter first, as fingers are
  type(side, 'Day', '')
  type(side, 'Day', date)
}
const leave = () =>
  act(() => (document.activeElement as HTMLElement | null)?.blur())
const press = (key: string, more = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...more })
const opener = () => screen.getByRole('button', { name: 'Open the calendar' })
const calendar = () => screen.getByRole('dialog', { hidden: true })
const isOpen = () => !!screen.queryByRole('dialog', { hidden: true })
const months = () =>
  within(calendar())
    .getAllByRole('grid')
    .map((grid) => grid.getAttribute('aria-label'))
    .join(' | ')
const button = (name: string | RegExp) =>
  within(calendar()).getByRole('button', { name })
/** A day of 2024, as `11-12` */
const day = (of: string) => {
  const name = new Date(`2024-${of}T00:00:00Z`).toLocaleDateString('en', {
    dateStyle: 'full',
    timeZone: 'UTC',
  })
  return within(calendar()).getByRole('gridcell', {
    name: new RegExp(`^${name}`),
  })
}
const look = (of: string) => day(of).className
const focused = () => document.activeElement?.getAttribute('aria-label')
const setMouse = (mouse: boolean) =>
  spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: mouse && query.includes('pointer: fine'),
        media: query,
      }) as MediaQueryList,
  )

describe('PeriodPicker', () => {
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

  it.each<[string, PeriodPickerProps]>([
    ['nothing yet', {}],
    ['a period', { defaultValue: STAY }],
    ['a period in Korean', { defaultValue: STAY, locale: 'ko' }],
    ['nothing to do', { defaultValue: STAY, disabled: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<PeriodPicker id="period" {...props} />)
    expect(container).toMatchSnapshot()
  })

  it('renders its calendar', () => {
    render(<PeriodPicker defaultValue={STAY} id="period" />)
    fireEvent.click(opener())
    expect(
      stableAnimations(calendar().parentElement!).querySelector(
        '[role=dialog]',
      ),
    ).toMatchSnapshot()
  })

  it('renders its steps', () => {
    render(<PeriodPicker defaultValue={STAY} id="period" />)
    fireEvent.click(document.querySelectorAll('[aria-haspopup]')[1]!)
    expect(button('Next').parentElement!.parentElement).toMatchSnapshot()
  })

  describe('typed', () => {
    it('goes on from the start to the end, and tells a whole period', () => {
      const onChange = mock()
      render(<PeriodPicker onChange={onChange} />)
      typeDay('Start', '2024-10-30')
      expect(part('End', 'Year')).toHaveFocus()
      expect(onChange).not.toHaveBeenCalled()
      typeDay('End', '2024-11-12')
      expect(part('End', 'Day')).toHaveFocus()
      expect(onChange.mock.calls).toEqual([[STAY]])
    })

    it('goes on over days that are there, with a digit no other can follow', () => {
      render(<PeriodPicker defaultValue={STAY} />)
      part('Start', 'Month').focus()
      type('Start', 'Month', '9')
      expect(part('Start', 'Day')).toHaveFocus()
      type('Start', 'Day', '5')
      expect(part('End', 'Year')).toHaveFocus()
      expect(written()).toBe('2024-09-05 ~ 2024-11-12')
    })

    it('goes back from the end to the start, and no further', () => {
      render(<PeriodPicker />)
      part('End', 'Year').focus()
      press('Backspace')
      expect(part('Start', 'Day')).toHaveFocus()
      press('ArrowRight')
      expect(part('End', 'Year')).toHaveFocus()
      part('Start', 'Year').focus()
      press('ArrowLeft')
      expect(part('Start', 'Year')).toHaveFocus()
    })

    it.each<[string, PeriodPickerProps, Side, string, string]>([
      ['no such day', {}, 'Start', '2024-02-30', 'There is no such date'],
      [
        'a day too late',
        { max: '2024-12-31', min: '2024-01-01' },
        'End',
        '2025-01-01',
        'Pick a date from 2024-01-01 to 2024-12-31',
      ],
      [
        'a day that cannot be picked',
        { isDateDisabled: (of) => of.endsWith('-13') },
        'End',
        '2024-11-13',
        'This date cannot be picked',
      ],
      [
        'an end before the start',
        {},
        'End',
        '2024-10-29',
        'The end is before the start',
      ],
      [
        'a period too long',
        { maxDays: 14 },
        'End',
        '2024-11-13',
        'Pick up to 14 days',
      ],
    ])('tells of %s, and does not take it', (_, props, side, of, text) => {
      const onChange = mock()
      render(
        <form>
          <PeriodPicker
            defaultValue={STAY}
            endName="to"
            onChange={onChange}
            startName="from"
            {...props}
          />
        </form>,
      )
      const field = document.querySelector<HTMLInputElement>(
        `[name="${side === 'Start' ? 'from' : 'to'}"]`,
      )!
      typeDay(side, of)
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toHaveTextContent(text)
      expect(part(side, 'Day')).toHaveAttribute('aria-invalid', 'true')
      expect(part(side, 'Day')).toHaveAccessibleDescription(text)
      expect(
        part(side === 'Start' ? 'End' : 'Start', 'Day'),
      ).not.toHaveAttribute('aria-invalid')
      expect(field.validationMessage).toBe(text)
      // Still there to be put right
      leave()
      expect(written()).toContain(of)
      const [start, end] =
        side === 'Start' ? ['2024-11-01', STAY.end] : [STAY.start, '2024-11-05']
      typeDay(side, side === 'Start' ? start : end)
      expect(screen.queryByRole('alert')).toBeNull()
      expect(onChange).toHaveBeenLastCalledWith({ end, start })
    })

    it('tells of the start first where both are wrong', () => {
      render(<PeriodPicker defaultValue={STAY} max="2024-12-31" />)
      typeDay('Start', '2024-02-30')
      typeDay('End', '2025-01-01')
      expect(screen.getByRole('alert')).toHaveTextContent(
        'There is no such date',
      )
    })

    it('fills up a part that is left', () => {
      const onChange = mock()
      render(<PeriodPicker defaultValue={STAY} onChange={onChange} />)
      part('End', 'Day').focus()
      type('End', 'Day', '3')
      expect(onChange).not.toHaveBeenCalled()
      leave()
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-03', start: '2024-10-30' }],
      ])
      expect(written()).toBe('2024-10-30 ~ 2024-11-03')
    })

    it.each<[string, PeriodPickerProps, () => void]>([
      [
        'only a part of it is there',
        { defaultValue: STAY },
        () => type('End', 'Day', ''),
      ],
      [
        'its owner does not take one',
        { value: STAY },
        () => type('End', 'Day', '20'),
      ],
    ])('brings the period back where %s', (_, props, change) => {
      render(<PeriodPicker {...props} />)
      part('End', 'Day').focus()
      change()
      expect(written()).not.toBe('2024-10-30 ~ 2024-11-12')
      leave()
      expect(written()).toBe('2024-10-30 ~ 2024-11-12')
    })

    it('keeps a part of one while a press is on it, as on a button that takes no focus', () => {
      render(<PeriodPicker />)
      typeDay('Start', '2024-10-30')
      const root = screen.getByRole('group', { name: 'Start' })
      fireEvent.pointerDown(root)
      leave()
      expect(written()).toBe('2024-10-30 ~ --')
      fireEvent.pointerUp(root)
      part('End', 'Year').focus()
      leave()
      expect(written()).toBe('-- ~ --')
    })

    it('is empty once all of it is gone', () => {
      const onChange = mock()
      render(<PeriodPicker defaultValue={STAY} onChange={onChange} />)
      for (const side of ['Start', 'End'] as const)
        for (const name of ['Year', 'Month', 'Day'] as const)
          type(side, name, '')
      expect(onChange.mock.calls).toEqual([[{ end: '', start: '' }]])
    })

    it.each<[string, Period]>([
      ['a day there is not', { end: '2024-02-30', start: '2024-02-01' }],
      ['days the wrong way around', { end: '2024-10-01', start: '2024-10-30' }],
      ['one day alone', { end: '', start: '2024-10-30' }],
    ])('takes no value with %s', (_, value) => {
      render(<PeriodPicker value={value} />)
      expect(written()).toBe('-- ~ --')
    })

    it('gives a press beside the parts to the first one', () => {
      const { rerender } = render(
        <PeriodPicker classNames={{ field: 'field' }} />,
      )
      const field = document.querySelector('.field')!
      expect(fireEvent.mouseDown(field)).toBe(false)
      expect(part('Start', 'Year')).toHaveFocus()
      expect(fireEvent.mouseDown(part('End', 'Day'))).toBe(true)
      rerender(<PeriodPicker classNames={{ field: 'field' }} disabled />)
      expect(fireEvent.mouseDown(field)).toBe(true)
    })
  })

  describe('typed beside its calendar', () => {
    const isShown = () => opener().getAttribute('aria-expanded') === 'true'

    it('shows the calendar for a press, and turns it to what is typed', () => {
      const onChange = mock()
      render(<PeriodPicker defaultValue={STAY} onChange={onChange} />)
      part('Start', 'Year').focus()
      expect(isShown()).toBe(false)
      fireEvent.click(part('Start', 'Year'))
      expect(months()).toBe('October 2024 | November 2024')
      type('Start', 'Year', '2023')
      expect(months()).toBe('October 2023 | November 2023')
      expect(part('Start', 'Month')).toHaveFocus()
      type('Start', 'Month', '2')
      expect(months()).toBe('February 2023 | March 2023')
      expect(part('Start', 'Day')).toHaveFocus()
      type('Start', 'Day', '5')
      expect(part('End', 'Year')).toHaveFocus()
      type('End', 'Year', '2023')
      expect(months()).toBe('October 2023 | November 2023')
      type('End', 'Month', '3')
      expect(months()).toBe('February 2023 | March 2023')
      expect(onChange.mock.calls.at(-1)).toEqual([
        { end: '2023-03-12', start: '2023-02-05' },
      ])
      expect(
        within(calendar()).getByRole('gridcell', { name: /March 12, 2023/ }),
      ).toHaveAttribute('aria-selected', 'true')
      expect(part('End', 'Day')).toHaveFocus()
    })

    it('tells nothing of a period that is on its way to another one', () => {
      render(<PeriodPicker defaultValue={STAY} />)
      fireEvent.click(part('Start', 'Year'))
      part('Start', 'Year').focus()
      const steps: [Side, Part, string][] = [
        // After the end, and with no such day in the month
        ['Start', 'Year', '2025'],
        ['Start', 'Month', '02'],
        ['Start', 'Day', '22'],
        ['End', 'Year', '2025'],
        ['End', 'Month', '02'],
      ]
      for (const [side, name, digits] of steps) {
        type(side, name, digits)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(part(side, name)).not.toHaveAttribute('aria-invalid')
      }
      type('End', 'Day', '')
      type('End', 'Day', '10')
      expect(screen.getByRole('alert')).toHaveTextContent('before the start')
      expect(part('End', 'Day')).toHaveAttribute('aria-invalid', 'true')
      // Told until it is right, by whichever day
      type('Start', 'Day', '12')
      expect(screen.getByRole('alert')).toHaveTextContent('before the start')
      type('Start', 'Day', '08')
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('tells of a period that is left on its way, once the press is over', () => {
      render(<PeriodPicker defaultValue={STAY} />)
      part('Start', 'Year').focus()
      type('Start', 'Year', '2025')
      fireEvent.pointerDown(document.body)
      leave()
      expect(screen.queryByRole('alert')).toBeNull()
      fireEvent.pointerUp(document.body)
      pass(10)
      expect(screen.getByRole('alert')).toHaveTextContent('before the start')
      expect(written()).toBe('2025-10-30 ~ 2024-11-12')
    })

    it('keeps what is wrong with what is typed as Tab closes the calendar', () => {
      const onChange = mock()
      render(<PeriodPicker defaultValue={STAY} onChange={onChange} />)
      typeDay('End', '2024-10-01')
      expect(isShown()).toBe(true)
      part('Start', 'Day').focus()
      press('Tab')
      expect(isShown()).toBe(true)
      part('End', 'Day').focus()
      press('Tab')
      expect(isShown()).toBe(false)
      pass(200)
      expect(written()).toBe('2024-10-30 ~ 2024-10-01')
      expect(screen.getByRole('alert')).toBeInTheDocument()
      leave()
      expect(written()).toBe('2024-10-30 ~ 2024-10-01')
    })

    it('leaves focus in the field after a key at the last day there is', () => {
      render(<PeriodPicker defaultValue={STAY} max="2024-11-12" />)
      fireEvent.click(opener())
      act(() => day('11-12').focus())
      press('End')
      press('ArrowDown')
      part('End', 'Month').focus()
      type('End', 'Month', '5')
      expect(part('End', 'Day')).toHaveFocus()
    })

    it('stays closed with a finger', () => {
      setMouse(false)
      render(<PeriodPicker defaultValue={STAY} />)
      fireEvent.click(part('Start', 'Year'))
      type('Start', 'Year', '2023')
      expect(isOpen()).toBe(false)
    })
  })

  describe('picked in its calendar', () => {
    const open = (props: PeriodPickerProps = {}) => {
      const onChange = mock()
      render(<PeriodPicker onChange={onChange} {...props} />)
      fireEvent.click(opener())
      return onChange
    }

    it('counts once it is confirmed', () => {
      const onChange = open({ defaultValue: STAY })
      expect(months()).toBe('October 2024 | November 2024')
      expect(focused()).toBe('Wednesday, October 30, 2024, Start')
      fireEvent.click(day('11-20'))
      expect(written()).toBe('2024-11-20 ~ --')
      expect(button('Confirm')).toBeDisabled()
      fireEvent.click(day('11-05'))
      expect(written()).toBe('2024-11-05 ~ 2024-11-20')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-20', start: '2024-11-05' }],
      ])
      expect(opener()).toHaveFocus()
      pass(200)
      expect(isOpen()).toBe(false)
      expect(written()).toBe('2024-11-05 ~ 2024-11-20')
    })

    it.each<[string, () => void]>([
      ['cancelled', () => fireEvent.click(button('Cancel'))],
      ['left with Escape', () => press('Escape')],
      ['closed by a press elsewhere', () => fireEvent.pointerDown(document)],
    ])('is as it was where it is %s', (_, close) => {
      const onChange = open({ defaultValue: STAY })
      fireEvent.click(day('11-20'))
      close()
      pass(200)
      expect(isOpen()).toBe(false)
      expect(written()).toBe('2024-10-30 ~ 2024-11-12')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('is emptied, and turned to today', () => {
      const onChange = open({
        defaultValue: { end: '2024-03-08', start: '2024-03-04' },
      })
      expect(months()).toBe('March 2024 | April 2024')
      fireEvent.click(button('Today'))
      expect(months()).toBe('November 2024 | December 2024')
      expect(written()).toBe('2024-03-04 ~ 2024-03-08')
      fireEvent.click(button('Reset'))
      expect(written()).toBe('-- ~ --')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([[{ end: '', start: '' }]])
    })

    it('shows what a period would be under the mouse', () => {
      open()
      const plain = look('11-20')
      const enter = (of: string, pointerType = 'mouse') =>
        fireEvent.pointerEnter(day(of), { pointerType })
      enter('11-20')
      expect(look('11-20')).toBe(plain)
      fireEvent.click(day('11-13'))
      enter('11-20', 'touch')
      expect(look('11-15')).toBe(look('11-22'))
      enter('11-20')
      expect(look('11-15')).not.toBe(look('11-22'))
      expect(day('11-15')).toHaveAttribute('aria-selected', 'false')
      enter('11-11')
      expect(look('11-15')).toBe(look('11-22'))
      expect(look('11-12')).not.toBe(look('11-22'))
      fireEvent.pointerLeave(within(calendar()).getAllByRole('grid')[0]!)
      expect(look('11-12')).toBe(look('11-22'))
      enter('11-20')
      const shown = look('11-15')
      fireEvent.click(day('11-20'))
      // Of a color of its own once it is one
      expect(look('11-15')).not.toBe(shown)
      expect(day('11-15')).toHaveAttribute('aria-selected', 'true')
    })

    it('has round corners at both ends alone', () => {
      open({ defaultValue: { end: '2024-11-07', start: '2024-11-05' } })
      const corners = (of: string) =>
        /(?:^| )border-radius-0-(\S+?)--/.exec(look(of))?.[1]
      expect(['11-05', '11-06', '11-07', '11-08'].map(corners)).toEqual([
        '8px_s_0_s_0_s_8px',
        '0',
        '0_s_8px_s_8px_s_0',
        '8px',
      ])
      fireEvent.click(day('11-06'))
      fireEvent.click(day('11-06'))
      expect(corners('11-06')).toBe('8px')
      expect(day('11-06')).toHaveAccessibleName(
        'Wednesday, November 6, 2024, Start, End',
      )
    })

    it('has each day once, in its own month', () => {
      open({ defaultValue: STAY })
      const cells = within(calendar()).getAllByRole('gridcell')
      expect(cells).toHaveLength(84)
      expect(cells.filter(({ tagName }) => tagName === 'BUTTON')).toHaveLength(
        31 + 30,
      )
    })

    it('keeps to the days there are', () => {
      const onChange = open({
        defaultValue: { end: '2024-11-15', start: '2024-11-11' },
        isDateDisabled: (of) => [0, 6].includes(new Date(of).getUTCDay()),
        max: '2024-12-20',
        maxDays: 14,
        min: '2024-10-07',
      })
      const refused = (of: string) => day(of).getAttribute('aria-disabled')
      expect(refused('11-16')).toBe('true')
      fireEvent.click(day('11-16'))
      expect(written()).toBe('2024-11-11 ~ 2024-11-15')
      expect(button('Next month')).toBeDisabled()
      fireEvent.click(day('11-18'))
      expect(refused('11-29')).toBeNull()
      expect(refused('12-02')).toBe('true')
      fireEvent.pointerEnter(day('12-02'), { pointerType: 'mouse' })
      expect(look('11-20')).toBe(look('11-21'))
      fireEvent.click(day('11-29'))
      // One that cannot be picked is struck, also between them
      expect(look('11-23')).toContain('line-through')
      expect(look('11-22')).not.toContain('line-through')
      fireEvent.click(button('Previous month'))
      expect(months()).toBe('October 2024 | November 2024')
      expect(button('Previous month')).toBeDisabled()
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-29', start: '2024-11-18' }],
      ])
    })

    it('moves with keys, and turns past the months it shows', () => {
      open({ defaultValue: STAY })
      press('ArrowRight')
      expect(focused()).toMatch(/October 31/)
      press('ArrowRight')
      expect(focused()).toMatch(/November 1/)
      expect(months()).toBe('October 2024 | November 2024')
      press('PageDown')
      expect(focused()).toMatch(/December 1/)
      expect(months()).toBe('November 2024 | December 2024')
      press('PageUp', { shiftKey: true })
      expect(focused()).toMatch(/December 1, 2023/)
      expect(months()).toBe('December 2023 | January 2024')
      expect(press('a')).toBe(true)
    })

    it('shows the days up to where keys are', () => {
      open({ defaultValue: STAY, maxDays: 14 })
      fireEvent.click(day('11-12'))
      act(() => day('11-12').focus())
      press('ArrowDown')
      expect(look('11-15')).not.toBe(look('11-22'))
      press('ArrowDown')
      expect(look('11-15')).toBe(look('11-22'))
    })

    it('has a day for keys to get to after its arrows', () => {
      open({ defaultValue: STAY })
      const reachable = () =>
        calendar()
          .querySelector('[role=gridcell][tabindex="0"]')
          ?.getAttribute('aria-label')
      fireEvent.click(button('Next month'))
      expect(reachable()).toMatch(/November 30/)
      fireEvent.click(day('12-25'))
      fireEvent.click(button('Previous month'))
      expect(reachable()).toMatch(/November 25/)
    })

    it('turns to what is typed meanwhile, which does not wait', () => {
      const onChange = open({ defaultValue: STAY })
      typeDay('Start', '2025-02-03')
      expect(months()).toBe('February 2025 | March 2025')
      // The end is not written yet
      expect(screen.queryByRole('alert')).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
      typeDay('End', '2025-02-01')
      expect(screen.getByRole('alert').nextElementSibling).toBe(calendar())
      typeDay('End', '2025-02-10')
      expect(onChange.mock.calls.at(-1)).toEqual([
        { end: '2025-02-10', start: '2025-02-03' },
      ])
      expect(isOpen()).toBe(true)
      fireEvent.click(button('Cancel'))
      expect(written()).toBe('2025-02-03 ~ 2025-02-10')
    })

    it('begins with a start that is typed', () => {
      const onChange = mock()
      render(<PeriodPicker onChange={onChange} />)
      typeDay('Start', '2024-11-05')
      fireEvent.click(day('11-08'))
      expect(written()).toBe('2024-11-05 ~ 2024-11-08')
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(button('Confirm'))
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-08', start: '2024-11-05' }],
      ])
    })

    it('ends with a day that is typed after one that is picked', () => {
      const onChange = open()
      fireEvent.click(day('11-05'))
      typeDay('End', '2024-11-08')
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-08', start: '2024-11-05' }],
      ])
    })

    it('has one month where there is no room for two', () => {
      const restore = replace(window, 'innerWidth', 527)
      open({ defaultValue: STAY })
      expect(months()).toBe('October 2024')
      fireEvent.click(button('Next month'))
      expect(months()).toBe('November 2024')
      act(() => day('11-30').focus())
      press('PageUp')
      expect(months()).toBe('October 2024')
      restore()
      act(() => {
        window.dispatchEvent(new Event('resize'))
      })
      expect(months()).toBe('October 2024 | November 2024')
      expect(stableAnimations(calendar()).outerHTML).toContain('512px')
    })
  })

  describe('picked in steps', () => {
    const touch = () =>
      document.querySelector<HTMLElement>('[aria-haspopup]:not([aria-label])')!
    const open = (props: PeriodPickerProps = {}) => {
      setMouse(false)
      const onChange = mock()
      render(<PeriodPicker onChange={onChange} {...props} />)
      fireEvent.click(touch())
      return onChange
    }
    const step = () => calendar().querySelector('[aria-current=step]')
    const go = (name: string) => fireEvent.click(button(name))

    it('asks for the start, and then for the end', () => {
      const onChange = open()
      expect(touch()).toHaveAttribute('aria-expanded', 'true')
      expect(step()).toHaveAccessibleName('Start')
      expect(button('End')).toBeDisabled()
      expect(button('Next')).toBeDisabled()
      fireEvent.click(day('11-05'))
      go('Next')
      expect(step()).toHaveAccessibleName('End')
      expect(button('Done')).toBeDisabled()
      expect(day('11-04')).toHaveAttribute('aria-disabled', 'true')
      fireEvent.click(day('11-05'))
      expect(step()).toHaveAccessibleName('End, Tuesday, November 5, 2024')
      go('Done')
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-05', start: '2024-11-05' }],
      ])
      expect(touch()).toHaveTextContent('Nov 5, 2024 ~ Nov 5, 2024')
      pass(200)
      expect(isOpen()).toBe(false)
    })

    it.each<[string, () => void]>([
      ['cancelled', () => go('Cancel')],
      ['closed', () => go('Close')],
    ])('is as it was where it is %s', (_, close) => {
      const onChange = open({ defaultValue: STAY })
      expect(months()).toBe('October 2024')
      fireEvent.click(day('10-07'))
      close()
      pass(200)
      expect(isOpen()).toBe(false)
      expect(onChange).not.toHaveBeenCalled()
      expect(touch()).toHaveTextContent('Oct 30, 2024 ~ Nov 12, 2024')
    })

    it('has another separator where its days are read', () => {
      const onChange = open({ defaultValue: STAY, separator: '.' })
      expect(touch()).toHaveTextContent('2024.10.30 ~ 2024.11.12')
      expect(calendar()).toHaveTextContent('2024.10.30')
      go('Next')
      go('Reset')
      expect(calendar()).toHaveTextContent('YYYY.MM.DD')
      go('Done')
      expect(onChange.mock.calls).toEqual([[{ end: '', start: '' }]])
    })

    it('goes back and forth with its days', () => {
      open({ defaultValue: STAY, maxDays: 20 })
      fireEvent.click(button(/^End/))
      expect(months()).toBe('November 2024')
      expect(day('11-18')).not.toHaveAttribute('aria-disabled')
      expect(day('11-19')).toHaveAttribute('aria-disabled', 'true')
      go('Back')
      expect(step()).toHaveAccessibleName('Start, Wednesday, October 30, 2024')
      expect(months()).toBe('October 2024')
      // Too long before the end, which is let go of
      fireEvent.click(day('10-10'))
      expect(button('End')).toBeEnabled()
    })

    it('empties a period there was', () => {
      const onChange = open({ defaultValue: STAY })
      go('Next')
      go('Reset')
      expect(step()).toHaveAccessibleName('Start')
      go('Today')
      expect(months()).toBe('November 2024')
      go('Done')
      expect(onChange.mock.calls).toEqual([[{ end: '', start: '' }]])
      expect(touch()).toHaveTextContent('Select a period')
    })

    it('gets to another month by its arrows, and by lists of years and months', () => {
      const restore = replace(HTMLElement.prototype, 'scrollTo', () => {})
      open({ max: '2026-06-30', min: '2023-03-01' })
      go('Previous month')
      expect(months()).toBe('October 2024')
      fireEvent.click(button(/^Month/))
      expect(button('Next month')).toBeDisabled()
      go('Back')
      fireEvent.click(button(/^Month/))
      fireEvent.click(within(calendar()).getByText('Mar'))
      expect(months()).toBe('March 2024')
      fireEvent.click(button(/^Year/))
      const years = within(calendar()).getByRole('listbox')
      fireEvent.scroll(years, { target: { scrollTop: 3 * 40 } })
      go('Confirm')
      expect(months()).toBe('March 2026')
      fireEvent.click(button(/^Month/))
      expect(
        within(calendar()).getByText('Jul').closest('button'),
      ).toHaveAttribute('aria-disabled', 'true')
      restore()
    })

    describe('on a low screen', () => {
      let restoreRects = () => {}
      afterEach(() => restoreRects())
      /** Lays out the weeks 39px apart after a head of 93px, in what scrolls */
      const layOut = (scroller: HTMLElement, room: number) => {
        for (const [name, value] of [
          ['clientHeight', room],
          ['scrollHeight', 93 + 6 * 39 + 12],
        ] as const)
          Object.defineProperty(scroller, name, { value })
        restoreRects = replace(
          HTMLElement.prototype,
          'getBoundingClientRect',
          function (this: HTMLElement) {
            if (this === scroller) {
              const own = Number.parseFloat(scroller.style.maxHeight)
              return new DOMRect(0, 200, 300, own || room)
            }
            const row = this.closest('[role=row]')
            const week = [...calendar().querySelectorAll('[role=row]')]
              .slice(1)
              .indexOf(row!)
            const top = 200 + 93 + week * 39 - scroller.scrollTop
            return new DOMRect(0, top, 300, 39)
          },
        )
      }
      const parts = () => {
        const inside =
          calendar().querySelector<HTMLElement>('[role=grid]')!.parentElement!
        return { all: inside.parentElement!.parentElement!, inside }
      }
      const resize = () =>
        act(() => {
          window.dispatchEvent(new Event('resize'))
        })

      it.each<[string, 'inside' | 'all', number, string]>([
        ['its calendar in the middle of a week', 'inside', 290, '268.5px'],
        [
          'all but its buttons where they are lower still',
          'all',
          290,
          '268.5px',
        ],
        ['nothing where there is room', 'inside', 339, ''],
      ])('cuts %s', (_, name, room, height) => {
        open({ defaultValue: STAY })
        const scroller = parts()[name]
        parts().inside.style.overflowY = name === 'inside' ? 'auto' : ''
        layOut(scroller, room)
        resize()
        expect(scroller.style.maxHeight).toBe(height)
        expect(
          parts()[name === 'inside' ? 'all' : 'inside'].style.maxHeight,
        ).toBe('')
      })

      it('shows the day that is picked, with a half of the week beside it', () => {
        open({ defaultValue: { end: '2024-11-30', start: '2024-10-01' } })
        const { inside } = parts()
        inside.style.overflowY = 'auto'
        layOut(inside, 200)
        resize()
        expect(inside.style.maxHeight).toBe('190.5px')
        go('Next')
        // The fifth week ends at 288px: `11-30` and half of the last one
        expect(inside.scrollTop).toBe(288 + 19.5 - 190.5)
        go('Back')
        // `10-01` in the first week, from 93px
        expect(inside.scrollTop).toBe(93 - 19.5)
        go('Next')
        go('Reset')
        expect(inside.scrollTop).toBe(0)
        // The second week is there to see, and stays where it is
        go('Today')
        expect(months()).toBe('November 2024')
        expect(inside.scrollTop).toBe(0)
      })

      it('follows keys, which stop at the last day', () => {
        open({ defaultValue: STAY, max: '2024-11-30' })
        go('Next')
        const { inside } = parts()
        inside.style.overflowY = 'auto'
        layOut(inside, 200)
        resize()
        act(() => day('11-12').focus())
        press('PageDown')
        expect(focused()).toMatch(/November 30/)
        expect(inside.scrollTop).toBe(288 + 19.5 - 190.5)
        press('ArrowRight')
        expect(focused()).toMatch(/November 30/)
        inside.scrollTop = 0
        fireEvent.click(day('11-13'))
        // A press is where it is seen
        expect(inside.scrollTop).toBe(0)
      })
    })

    it('stops at the first and the last month', () => {
      open({ max: '2024-11-30', min: '2024-10-15' })
      expect(button('Next month')).toBeDisabled()
      go('Previous month')
      expect(button('Previous month')).toBeDisabled()
      expect(button('Next month')).toBeEnabled()
    })

    it('moves with keys as well', () => {
      open()
      act(() => day('11-09').focus())
      press('ArrowDown')
      expect(focused()).toMatch(/November 16/)
      expect(press('a')).toBe(true)
    })
  })

  describe('in a form', () => {
    it('is sent, filled in and reset', () => {
      const onChange = mock()
      render(
        <form>
          <PeriodPicker
            defaultValue={STAY}
            endName="to"
            onChange={onChange}
            startName="from"
          />
        </form>,
      )
      const form = document.querySelector('form')!
      const field = (name: string) =>
        document.querySelector<HTMLInputElement>(`[name="${name}"]`)!
      expect([...new FormData(form)]).toEqual([
        ['from', '2024-10-30'],
        ['to', '2024-11-12'],
      ])
      fireEvent.change(field('from'), { target: { value: 'soon' } })
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.change(field('to'), { target: { value: '2024-11-20' } })
      expect(onChange.mock.calls).toEqual([
        [{ end: '2024-11-20', start: '2024-10-30' }],
      ])
      fireEvent.reset(form)
      expect(written()).toBe('2024-10-30 ~ 2024-11-12')
    })

    it('is asked for, and shows where it is', () => {
      render(
        <form>
          <PeriodPicker endName="to" required startName="from" />
        </form>,
      )
      const field = document.querySelector<HTMLInputElement>('[name="to"]')!
      expect(field.checkValidity()).toBe(false)
      act(() => field.focus())
      expect(part('End', 'Year')).toHaveFocus()
    })
  })

  it('tells what is wrong with it', () => {
    render(
      <PeriodPicker aria-label="Trip" error errorMessage="Pick the days" />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Pick the days')
    expect(part('Start', 'Day')).toHaveAttribute('aria-invalid', 'true')
    expect(part('End', 'Day')).toHaveAttribute('aria-invalid', 'true')
  })

  it('is named by its label, and gives its box and its events to its owner', () => {
    const ref = createRef<HTMLDivElement>()
    const events = {
      onBlur: mock(),
      onPointerDown: mock(),
      onPointerUp: mock(),
    }
    const Controlled = () => {
      const [value, setValue] = useState(STAY)
      return (
        <>
          <label htmlFor="stay">Stay</label>
          <PeriodPicker
            ref={ref}
            className="own"
            classNames={{ day: 'day', errorMessage: 'message' }}
            colors={{ primary: '#2CA353' }}
            id="stay"
            onChange={setValue}
            value={value}
            width={320}
            {...events}
          />
        </>
      )
    }
    render(<Controlled />)
    expect(screen.getByRole('group', { name: 'Stay' })).toBe(ref.current!)
    expect(ref.current).toHaveClass('own')
    expect(ref.current!.style.getPropertyValue('--periodWidth')).toBe('320px')
    fireEvent.pointerDown(ref.current!)
    fireEvent.pointerUp(ref.current!)
    part('End', 'Day').focus()
    type('End', 'Day', '')
    type('End', 'Day', '20')
    leave()
    for (const event of Object.values(events)) expect(event).toHaveBeenCalled()
    expect(written()).toBe('2024-10-30 ~ 2024-11-20')
    fireEvent.click(opener())
    expect(day('11-20')).toHaveClass('day')
  })
})
