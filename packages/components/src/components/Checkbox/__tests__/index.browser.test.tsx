import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, userEvent } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Checkbox } from '../index'

/** The marks in a box that are as large as they are, and not at the size of nothing */
const marks = (container: HTMLElement) =>
  [...container.querySelectorAll('svg')].filter(
    (svg) => !svg.parentElement!.className.includes('scale'),
  )

/** What it changes to in a state */
const looks = (element: Element, state: string) =>
  [...element.classList]
    .filter((name) => name.includes(state))
    // The state is on it, or on the input before it
    .map((name) => name.split(/-(?:_|input_)/)[0])
    .sort()

describe('Checkbox', () => {
  it('should render basic checkbox', () => {
    const { container } = render(
      <Checkbox id="checkbox">Test Checkbox</Checkbox>,
    )
    expect(container).toMatchSnapshot()
  })

  it('should render checked checkbox', () => {
    const { container } = render(
      <Checkbox checked id="checkbox">
        Test Checkbox
      </Checkbox>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toBeChecked()
  })

  it('should render disabled checkbox', () => {
    const { container } = render(
      <Checkbox disabled id="checkbox">
        Test Checkbox
      </Checkbox>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toBeDisabled()
  })

  it('should render disabled and checked checkbox', () => {
    const { container } = render(
      <Checkbox checked disabled id="checkbox">
        Test Checkbox
      </Checkbox>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toBeChecked()
    expect(container.querySelector('input')).toBeDisabled()
  })

  it('should render checkbox with custom child', () => {
    const { container } = render(
      <Checkbox id="checkbox">
        <div>Custom Child</div>
      </Checkbox>,
    )
    expect(container).toMatchSnapshot()
  })

  // onChange 로직 테스트
  it('should call onChange with true when checkbox is clicked and unchecked', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox checked={false} id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toBeInTheDocument()

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).toHaveBeenCalledWith(true)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('should call onChange with false when checkbox is clicked and checked', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox checked={true} id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).toHaveBeenCalledWith(false)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('should not call onChange when disabled is true', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox disabled id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('should not call onChange when onChange prop is not provided', async () => {
    const { container } = render(
      <Checkbox id="checkbox">Test Checkbox</Checkbox>,
    )

    const input = container.querySelector('input')

    // Should not throw error when clicking without onChange
    await act(async () => {
      await userEvent.click(input!)
    })

    // Test passes if no error is thrown
    expect(true).toBe(true)
  })

  it('should not call onChange when both disabled and onChange are provided', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox checked={false} disabled id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('should handle label click and trigger onChange', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox checked={false} id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const label = container.querySelector('label')
    expect(label).toBeInTheDocument()

    await act(async () => {
      await userEvent.click(label!)
    })

    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('should not trigger onChange on label click when disabled', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox disabled id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const label = container.querySelector('label')

    await act(async () => {
      await userEvent.click(label!)
    })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('should pass correct event target checked value to onChange', async () => {
    const onChange = mock()
    const { container } = render(
      <Checkbox checked={false} id="checkbox" onChange={onChange}>
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input') as HTMLInputElement

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).toHaveBeenCalledWith(true)
    expect(input.checked).toBe(false)
  })

  it('should have proper accessibility attributes', () => {
    const { container } = render(
      <Checkbox id="checkbox">Test Checkbox</Checkbox>,
    )

    const input = container.querySelector('input')

    expect(input).toHaveAttribute('type', 'checkbox')
  })

  it('should display CheckIcon when checked', () => {
    const { container } = render(
      <Checkbox checked id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(marks(container)).toHaveLength(1)
  })

  it('should not display CheckIcon when unchecked', () => {
    const { container } = render(
      <Checkbox checked={false} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(marks(container)).toHaveLength(0)
  })

  it('should pass through additional props to input element', () => {
    const { container } = render(
      <Checkbox
        data-testid="custom-checkbox"
        id="checkbox"
        name="test-name"
        value="test-value"
      >
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toHaveAttribute('data-testid', 'custom-checkbox')
    expect(input).toHaveAttribute('name', 'test-name')
    expect(input).toHaveAttribute('value', 'test-value')
  })

  // colors prop 테스트
  it('should render with custom colors', () => {
    const customColors = {
      primary: '#ff0000',
      border: '#00ff00',
      text: '#0000ff',
      inputBg: '#ffff00',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(container).toMatchSnapshot()
  })

  it('should render with partial custom colors', () => {
    const partialColors = {
      primary: '#ff0000',
      text: '#0000ff',
    }

    const { container } = render(
      <Checkbox colors={partialColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(container).toMatchSnapshot()
  })

  it('should render checked checkbox with custom colors', () => {
    const customColors = {
      primary: '#ff0000',
      border: '#00ff00',
      text: '#0000ff',
      inputBg: '#ffff00',
      checkIcon: '#000000',
    }

    const { container } = render(
      <Checkbox checked colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(container).toMatchSnapshot()
  })

  it('should render disabled checkbox with custom colors', () => {
    const customColors = {
      primary: '#ff0000',
      border: '#00ff00',
      text: '#0000ff',
      inputBg: '#ffff00',
      checkIcon: '#000000',
    }

    const { container } = render(
      <Checkbox colors={customColors} disabled id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    expect(container).toMatchSnapshot()
  })

  it('should apply primary color to CSS variables', () => {
    const customColors = {
      primary: '#red-custom',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toHaveStyle({
      '--primary': '#red-custom',
    })
  })

  it('should apply border color to CSS variables', () => {
    const customColors = {
      border: '#border-custom',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toHaveStyle({
      '--border': '#border-custom',
    })
  })

  it('should apply text color to CSS variables', () => {
    const customColors = {
      text: '#text-custom',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('span')
    expect(input).toHaveStyle({
      '--text': '#text-custom',
    })
  })

  it('should apply inputBg color to CSS variables', () => {
    const customColors = {
      inputBg: '#inputBg-custom',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toHaveStyle({
      '--inputBg': '#inputBg-custom',
    })
  })

  it('should apply checkIcon color to CSS variables', () => {
    const customColors = {
      checkIcon: '#checkIcon-custom',
    }

    const { container } = render(
      <Checkbox checked colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('label svg')
    expect(input).toHaveStyle({
      '--checkIcon': '#checkIcon-custom',
    })
  })

  it('should apply all custom colors to CSS variables', () => {
    const customColors = {
      primary: '#primary-custom',
      border: '#border-custom',
      text: '#text-custom',
      inputBg: '#inputBg-custom',
      checkIcon: '#checkIcon-custom',
    }

    const { container } = render(
      <Checkbox colors={customColors} id="checkbox">
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')
    expect(input).toHaveStyle({
      '--primary': '#primary-custom',
      '--border': '#border-custom',
      '--inputBg': '#inputBg-custom',
    })
  })

  it('should not apply CSS variables when colors prop is not provided', () => {
    const { container } = render(
      <Checkbox id="checkbox">Test Checkbox</Checkbox>,
    )

    const input = container.querySelector('input')
    // CSS 변수가 undefined로 설정되지 않아야 함
    expect(input?.style.getPropertyValue('--primary')).toBe('')
    expect(input?.style.getPropertyValue('--border')).toBe('')
    expect(input?.style.getPropertyValue('--text')).toBe('')
    expect(input?.style.getPropertyValue('--inputBg')).toBe('')
    expect(input?.style.getPropertyValue('--checkIcon')).toBe('')
  })

  it('should work properly with onChange when colors are applied', async () => {
    const onChange = mock()
    const customColors = {
      primary: '#ff0000',
      border: '#00ff00',
      text: '#0000ff',
      inputBg: '#ffff00',
      checkIcon: '#000000',
    }

    const { container } = render(
      <Checkbox
        checked={false}
        colors={customColors}
        id="checkbox"
        onChange={onChange}
      >
        Test Checkbox
      </Checkbox>,
    )

    const input = container.querySelector('input')

    await act(async () => {
      await userEvent.click(input!)
    })

    expect(onChange).toHaveBeenCalledWith(true)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('hands its ref to the checkbox input', () => {
    const ref = createRef<HTMLInputElement>()
    render(<Checkbox ref={ref}>Test Checkbox</Checkbox>)
    expect(ref.current?.type).toBe('checkbox')
  })

  it.each<[string, React.ReactNode, boolean]>([
    ['text', 'Option', true],
    ['text with a value in it', ['Option ', 1], true],
    ['a number', 1, true],
    ['an element', <b key="b">Option</b>, false],
    ['text beside an element', ['Option ', <b key="b">1</b>], false],
  ])('gives its look to %s', (_, children, styled) => {
    const { container } = render(
      <Checkbox colors={{ text: 'navy' }}>{children}</Checkbox>,
    )
    const label = container.querySelectorAll('label')[1]!
    const text = [...label.children].some(
      (child) =>
        (child as HTMLElement).style.getPropertyValue('--text') === 'navy',
    )
    expect(text).toBe(styled)
  })

  it.each([
    ['box', false, false],
    ['box', true, true],
    ['check', false, true],
    ['check', true, true],
  ] as const)(
    'a %s one that is checked is %p has a check: %p',
    (variant, checked, has) => {
      const { container, getByRole } = render(
        <Checkbox checked={checked} readOnly variant={variant}>
          Terms
        </Checkbox>,
      )
      expect(getByRole('checkbox').matches(':checked')).toBe(checked)
      expect(marks(container)).toHaveLength(has ? 1 : 0)
    },
  )

  it.each([
    ['box', false],
    ['box', true],
    ['check', false],
    ['check', true],
  ] as const)(
    'shows a press on a %s with checked %p as a mouse over it',
    (variant, checked) => {
      const { getByRole } = render(
        <Checkbox checked={checked} readOnly variant={variant} />,
      )
      const input = getByRole('checkbox')
      const changed = [input, input.nextElementSibling!].filter((part) => {
        expect(looks(part, '_c_active')).toEqual(looks(part, '_c_hover'))
        return looks(part, '_c_active').length > 0
      })
      // The box itself, or the check without one
      expect(changed).toEqual([
        variant === 'box' ? input : input.nextElementSibling!,
      ])
      for (const name of changed[0]!.classList)
        if (name.includes('_c_active')) expect(name).toContain('_c_disabled')
    },
  )

  it.each(['box', 'check'] as const)(
    'keeps the mark of a %s off the line of the text, which would move it down',
    (variant) => {
      const { container } = render(
        <Checkbox checked readOnly variant={variant} />,
      )
      const all = [...container.querySelectorAll('svg')]
      expect(all.length).toBeGreaterThan(0)
      for (const svg of all) expect(svg).toHaveClass('display-0-block--1')
    },
  )

  describe('for some of a list', () => {
    const line = (container: HTMLElement) =>
      marks(container).map((svg) =>
        svg.querySelector('path')!.getAttribute('d')!.includes('H'),
      )

    it.each([
      ['box', false],
      ['box', true],
      ['check', false],
      ['check', true],
    ] as const)('shows a line on a %s with checked %p', (variant, checked) => {
      const { container, getByRole, rerender } = render(
        <Checkbox checked={checked} indeterminate variant={variant}>
          All
        </Checkbox>,
      )
      expect(getByRole('checkbox')).toBePartiallyChecked()
      expect(line(container)).toEqual([true])

      rerender(
        <Checkbox checked variant={variant}>
          All
        </Checkbox>,
      )
      expect(getByRole('checkbox')).not.toBePartiallyChecked()
      expect(line(container)).toEqual([false])
    })

    it('bounces as it is filled or emptied, and only then', () => {
      const box = () => container.querySelector('label')!
      const motion = () =>
        [...box().classList].find((name) => name.startsWith('animation-name-'))
      const { container, rerender } = render(<Checkbox checked readOnly />)
      expect(motion()).toBeUndefined()
      rerender(<Checkbox checked={false} readOnly />)
      const out = motion()
      expect(out).toBeDefined()
      rerender(<Checkbox checked readOnly />)
      expect(motion()).toBeDefined()
      expect(motion()).not.toBe(out)
      // It would bounce again where it is hidden and shown
      fireEvent.animationEnd(box())
      expect(motion()).toBeUndefined()
      // Its mark alone changes
      rerender(<Checkbox checked indeterminate readOnly />)
      expect(motion()).toBeUndefined()
    })

    it('does not bounce without a box', () => {
      const { container, rerender } = render(
        <Checkbox checked readOnly variant="check" />,
      )
      rerender(<Checkbox checked={false} readOnly variant="check" />)
      expect(container.querySelector('label')!.className).not.toContain(
        'animation-name-',
      )
    })

    it('keeps the line when a press changes nothing', async () => {
      const onChange = mock()
      const ref = createRef<HTMLInputElement>()
      render(
        <Checkbox ref={ref} checked={false} indeterminate onChange={onChange}>
          All
        </Checkbox>,
      )

      await act(async () => {
        await userEvent.click(ref.current!)
      })
      expect(onChange.mock.calls).toEqual([[true]])
      expect(ref.current).toBePartiallyChecked()
    })
  })

  describe('without a box', () => {
    const motion = (element: Element) =>
      [...element.classList].find((name) => name.startsWith('animation-name-'))
    /** What moves, and how many marks are in it: the gray one is under the one that is drawn */
    const look = (container: HTMLElement) => {
      const all = marks(container)
      const moved = container.querySelector('input + * > span')!
      return {
        moved,
        pops: motion(moved),
        draws: motion(all.at(-1)!.parentElement!),
        count: all.length,
        lines: all.map((svg) =>
          svg.querySelector('path')!.getAttribute('d')!.includes('H'),
        ),
      }
    }
    const show = (props: { checked?: boolean; indeterminate?: boolean }) => (
      <Checkbox checked={false} readOnly variant="check" {...props}>
        Terms
      </Checkbox>
    )

    it.each([
      ['a check', { checked: true }, false],
      ['a line', { indeterminate: true }, true],
    ])('draws %s over the gray one and pops', (_, props, line) => {
      const { container, rerender } = render(show({}))
      const rest = look(container)
      expect(rest).toMatchObject({ count: 1, lines: [false] })
      expect(rest.pops).toBeUndefined()
      expect(rest.draws).toBeUndefined()

      rerender(show(props))
      const on = look(container)
      expect(on).toMatchObject({ count: 2, lines: [line, line] })
      expect(on.pops).toBeDefined()
      expect(on.draws).toBeDefined()

      // The line is drawn before it has popped
      fireEvent.animationEnd(marks(container).at(-1)!)
      expect(look(container).count).toBe(2)
      // It would move again where it is hidden and shown
      fireEvent.animationEnd(on.moved)
      const end = look(container)
      expect(end).toMatchObject({ count: 1, lines: [line] })
      expect(end.pops).toBeUndefined()
      expect(end.draws).toBeUndefined()
    })

    it('is gray at once as it is unchecked, and pops another way', () => {
      const { container, rerender } = render(show({}))
      rerender(show({ checked: true }))
      const on = look(container)
      rerender(show({}))
      const off = look(container)
      expect(off.count).toBe(1)
      expect(off.draws).toBeUndefined()
      expect(off.pops).toBeDefined()
      expect(off.pops).not.toBe(on.pops)
      // It starts again, where the one before has not ended
      expect(off.moved).not.toBe(on.moved)
    })

    it('only pops as a line and a check take the place of each other', () => {
      const { container, rerender } = render(show({ indeterminate: true }))
      expect(look(container).pops).toBeUndefined()
      for (const [props, line] of [
        [{ checked: true }, false],
        [{ indeterminate: true }, true],
      ] as const) {
        rerender(show(props))
        const now = look(container)
        expect(now).toMatchObject({ count: 1, lines: [line] })
        expect(now.pops).toBeDefined()
        expect(now.draws).toBeUndefined()
      }
    })

    it('stays as it is where its parent is drawn again', () => {
      const { container, rerender } = render(show({ checked: true }))
      const { moved } = look(container)
      rerender(show({ checked: true }))
      expect(look(container)).toMatchObject({ count: 1, moved })
      expect(look(container).pops).toBeUndefined()
    })

    it('has the gray of a disabled one under it', () => {
      const under = (disabled: boolean) => {
        const { container, rerender } = render(
          <Checkbox checked={false} disabled={disabled} variant="check" />,
        )
        rerender(<Checkbox checked disabled={disabled} variant="check" />)
        return marks(container)[0]!.parentElement!.className
      }
      expect(under(true)).not.toBe(under(false))
    })
  })

  it('has no label where it is named without one', () => {
    const { container, getByRole } = render(<Checkbox aria-label="Row 1" />)

    expect(getByRole('checkbox', { name: 'Row 1' })).toBeInTheDocument()
    expect(container.querySelectorAll('label')).toHaveLength(1)
  })
})
