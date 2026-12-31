import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, userEvent } from 'bun-test-env-dom'

import { Toggle } from '../index'

/** What it changes to in a state */
const looks = (element: Element, state: string) =>
  [...element.classList]
    .filter((name) => name.includes(state))
    .map((name) => name.split('-_')[0])
    .sort()

describe('Toggle', () => {
  it('should Toggle snapshot', () => {
    expect(render(<Toggle />).container).toMatchSnapshot()
    expect(render(<Toggle disabled />).container).toMatchSnapshot()
    expect(render(<Toggle defaultValue={true} />).container).toMatchSnapshot()
    expect(render(<Toggle value={true} />).container).toMatchSnapshot()
    expect(render(<Toggle variant="switch" />).container).toMatchSnapshot()
    expect(
      render(<Toggle disabled variant="switch" />).container,
    ).toMatchSnapshot()
    expect(
      render(<Toggle defaultValue={true} variant="switch" />).container,
    ).toMatchSnapshot()
    expect(
      render(<Toggle value={true} variant="switch" />).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Toggle
          className="test-toggle-wrapper  "
          classNames={{ toggle: 'test-toggle' }}
          value={true}
          variant="switch"
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Toggle
          style={{
            backgroundColor: 'blue',
          }}
          styles={{
            toggle: {
              backgroundColor: 'blue',
            },
          }}
          value={true}
          variant="switch"
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Toggle
          colors={{
            primary: 'blue',
            bg: 'blue',
            hoverBg: 'blue',
            primaryHoverBg: 'blue',
            disabledBg: 'blue',
            switchHoverOutline: 'blue',
            switchShadow: 'blue',
          }}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Toggle
          colors={{
            primary: 'blue',
            bg: 'blue',
            hoverBg: 'blue',
            primaryHoverBg: 'blue',
            disabledBg: 'blue',
            switchHoverOutline: 'blue',
            switchShadow: 'blue',
          }}
          variant="switch"
        />,
      ).container,
    ).toMatchSnapshot()
  })

  it('should change value when use onChange prop', async () => {
    const onChange = mock()
    const { container } = render(
      <Toggle className="test" onChange={onChange} />,
    )
    const toggleButton = container.querySelector('.test')
    const input = container.querySelector('input')
    toggleButton &&
      (await act(async () => {
        await userEvent.click(toggleButton)
      }))
    expect(input).toHaveAttribute('value', 'true')
  })

  it('is a switch toggled by Space and Enter', () => {
    const onChange = mock()
    const { getByRole, container } = render(
      <Toggle aria-label="Dark mode" name="dark" onChange={onChange} />,
    )
    const toggle = getByRole('switch')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAttribute('aria-label', 'Dark mode')
    expect(toggle).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(toggle, { key: ' ' })
    expect(onChange).toHaveBeenLastCalledWith(true)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(toggle, { key: 'Enter' })
    expect(onChange).toHaveBeenLastCalledWith(false)
    fireEvent.keyDown(toggle, { key: 'a' })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(container.querySelector('input')).toHaveAttribute('name', 'dark')
  })

  it('ignores keys and leaves the tab order when disabled', () => {
    const onChange = mock()
    const { getByRole, container } = render(
      <Toggle aria-labelledby="l" disabled onChange={onChange} />,
    )
    const toggle = getByRole('switch')
    expect(toggle).toHaveAttribute('tabindex', '-1')
    expect(toggle).toHaveAttribute('aria-labelledby', 'l')
    fireEvent.keyDown(toggle, { key: ' ' })
    expect(onChange).not.toHaveBeenCalled()
    expect(container.querySelector('input')).toBeDisabled()
  })

  it.each([
    ['off', 'ON', false, [[true]]],
    ['off', 'OFF', false, []],
    ['on', 'OFF', true, [[false]]],
    ['on', 'ON', true, []],
  ])('when %s, a press on %s asks for that', (_, text, value, calls) => {
    const onChange = mock()
    const { getByText, getByRole } = render(
      <Toggle
        aria-label="Sound"
        defaultValue={value}
        labels={{ off: 'OFF', on: 'ON' }}
        onChange={onChange}
      />,
    )
    fireEvent.click(getByText(text))
    expect(onChange.mock.calls).toEqual(calls)
    expect(getByRole('switch')).toHaveAttribute(
      'aria-checked',
      String(text === 'ON'),
    )
  })

  it('does nothing by a press on its labels when disabled', () => {
    const onChange = mock()
    const { getByText, container } = render(
      <Toggle disabled labels={{ off: 'OFF', on: 'ON' }} onChange={onChange} />,
    )
    fireEvent.click(getByText('ON'))
    expect(onChange).not.toHaveBeenCalled()
    expect(container).toMatchSnapshot()
  })

  it('takes one label alone, and class names for what is around', () => {
    const { container, getByRole } = render(
      <Toggle
        classNames={{ container: 'around', label: 'text' }}
        colors={{ caption: 'gray', text: 'black' }}
        labels={{ on: 'ON' }}
      />,
    )
    expect(container.querySelector('.around')).toContainElement(
      getByRole('switch'),
    )
    const labels = container.querySelectorAll('.text')
    expect(labels).toHaveLength(1)
    expect(labels[0]).toHaveAttribute('aria-hidden', 'true')
    expect(labels[0].getAttribute('style')).toContain('--caption: gray')
    expect(labels[0].getAttribute('style')).toContain('--text: black')
  })

  it.each([
    ['sm', '28px', '16px', '12px', '16px'],
    ['md', '36px', '20px', '16px', '20px'],
    ['lg', '50px', '28px', '24px', '28px'],
  ] as const)(
    'one of %s is %s by %s, with a knob of %s or %s on a thin bar',
    (size, width, height, knob, larger) => {
      const has = (element: Element, start: string) =>
        [...element.classList].find((name) => name.startsWith(start))
      for (const [variant, box] of [
        ['default', knob],
        ['switch', larger],
      ] as const) {
        const { container } = render(<Toggle size={size} variant={variant} />)
        const toggle = container.querySelector('[role=switch]')!
        expect(has(toggle, 'width-')).toContain(width)
        expect(has(toggle, 'height-')).toContain(height)
        expect(has(toggle.firstElementChild!, 'width-')).toContain(box)
      }
    },
  )

  it('has the shadows of its knob only where they are given', () => {
    const { container, rerender } = render(<Toggle variant="switch" />)
    const knob = () =>
      container.querySelector('[role=switch]')!.firstElementChild!
    const shadows = () =>
      [...knob().classList].filter((name) => /^(filter|box-shadow)-/.test(name))
    expect(shadows()).toEqual([])
    rerender(
      <Toggle
        colors={{ switchHoverOutline: 'pink', switchShadow: 'gray' }}
        variant="switch"
      />,
    )
    // Its own, and the line around it under a mouse and under a finger
    expect(shadows()).toHaveLength(3)
  })

  it.each([false, true])(
    'shows a press as a mouse over it with a value of %p, unless it is disabled',
    (value) => {
      const toggle = (disabled: boolean) => (
        <Toggle
          colors={{ switchHoverOutline: 'pink' }}
          disabled={disabled}
          value={value}
        />
      )
      const { getByRole, rerender } = render(toggle(false))
      const bar = getByRole('switch')
      for (const part of [bar, bar.firstElementChild!]) {
        expect(looks(part, '_c_active')).toHaveLength(1)
        expect(looks(part, '_c_active')).toEqual(looks(part, '_c_hover'))
      }

      rerender(toggle(true))
      expect(looks(bar.firstElementChild!, '_c_active')).toEqual([])
      expect(
        [...bar.classList].filter((name) => name.includes('_c_active')),
      ).toEqual([expect.stringContaining('_c_not_lp__lb_aria-disabled')])
    },
  )

  it.each([
    [undefined, false],
    ['orange', true],
  ])(
    'with a primary of %p, leaving out the hover of the theme is %p',
    (primary, leaves) => {
      const { getByRole } = render(<Toggle colors={{ primary }} defaultValue />)
      expect(
        (getByRole('switch').getAttribute('style') ?? '').includes(
          '--primaryHover: initial',
        ),
      ).toBe(leaves)
    },
  )
})
