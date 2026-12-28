import { describe, expect, it, jest, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'

import { Button } from '../index'

describe('Button accessible name', () => {
  it('takes its name from its text, not from a forced label', () => {
    const { container } = render(<Button>Save changes</Button>)
    const button = container.querySelector('button')!

    expect(button).not.toHaveAttribute('aria-label')
    expect(button.textContent).toBe('Save changes')
  })

  it('keeps a label given by the caller, as an icon-only button needs', () => {
    const { container } = render(<Button aria-label="Close" icon={<svg />} />)

    expect(container.querySelector('button')).toHaveAttribute(
      'aria-label',
      'Close',
    )
  })
})

describe('Button loading', () => {
  it('announces the busy state and cannot be activated twice', () => {
    const onClick = mock()
    const { container } = render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    const button = container.querySelector('button')!

    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it.each([
    [undefined, 'Loading'],
    ['Saving', 'Saving'],
  ])('has %p read as %p, outside of itself', (loadingLabel, text) => {
    jest.useFakeTimers()
    try {
      const { container, rerender, unmount } = render(
        <Button loadingLabel={loadingLabel}>Save</Button>,
      )
      const button = container.querySelector('button')!
      const status = () => document.querySelector('[role=status]')
      expect(status()).toBeNull()
      expect(button).not.toHaveAttribute('aria-busy')
      expect(button).not.toHaveAttribute('aria-disabled')

      rerender(
        <Button loading loadingLabel={loadingLabel}>
          Save
        </Button>,
      )
      expect(button).toHaveAccessibleName('Save')
      expect(button.contains(status())).toBe(false)
      // A region has to be there first
      expect(status()?.textContent).toBe('')
      act(() => jest.advanceTimersByTime(100))
      expect(status()?.textContent).toBe(text)
      rerender(<Button loadingLabel={loadingLabel}>Save</Button>)
      expect(status()).toBeNull()

      rerender(<Button loading>Save</Button>)
      unmount()
      act(() => jest.advanceTimersByTime(100))
      expect(status()).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  it('is read in the dialog it is in, which hides the rest', () => {
    const { container } = render(
      <dialog open>
        <Button loading>Save</Button>
      </dialog>,
    )
    expect(
      container.querySelector('dialog')!.querySelector('[role=status]'),
    ).toBeInTheDocument()
  })

  it('stays actionable while loading when it is told not to disable', () => {
    const onClick = mock()
    const { container } = render(
      <Button disableWhileLoading={false} loading onClick={onClick}>
        Save
      </Button>,
    )
    const button = container.querySelector('button')!

    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).not.toBeDisabled()
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('stays disabled when the caller disables it, loading or not', () => {
    const { container } = render(
      <Button disabled disableWhileLoading={false}>
        Save
      </Button>,
    )

    expect(container.querySelector('button')).toBeDisabled()
  })
})

const classesOf = (element: Element, start: string) =>
  // Not those of what is in it, which have a selector
  [...element.classList].filter(
    (name) => name.startsWith(start) && !name.includes('-_a_'),
  )

describe('Button looks', () => {
  it.each([
    ['primary', false, 'inherit'],
    ['default', false, 'var_lp_--primary'],
    ['default', true, 'inherit'],
  ] as const)(
    'has a spinner on a %s one, dangerous %p, in the color of %s',
    (variant, danger, color) => {
      const { container } = render(
        <Button danger={danger} loading variant={variant}>
          Save
        </Button>,
      )
      const spinner = container.querySelector('[role=presentation]')!
      expect(spinner).toHaveAttribute('aria-hidden', 'true')
      expect(classesOf(spinner, 'color-')[0]).toContain(color)
    },
  )

  it.each([
    [{}, true],
    [{ disabled: true }, true],
    [{ disabled: true, loading: true }, true],
    [{ loading: true }, false],
  ])(
    'has the colors of a disabled one ready, for a fieldset too, with %p: %p',
    (props, ready) => {
      const { getByRole } = render(<Button {...props}>Save</Button>)
      expect(
        [...getByRole('button').classList].some((name) =>
          name.includes('--inputDisabledBg'),
        ),
      ).toBe(ready)
    },
  )

  it.each([
    [{}, 'not-allowed'],
    [{ disabled: true }, 'not-allowed'],
    [{ disabled: true, loading: true }, 'not-allowed'],
    [{ loading: true }, 'wait'],
  ])(
    'has the cursor of what cannot be pressed ready, for a fieldset too, with %p: %s',
    (props, cursor) => {
      const { getByRole } = render(<Button {...props}>Save</Button>)
      expect(
        [...getByRole('button').classList].filter(
          (name) => name.startsWith('cursor-') && name.includes('_disabled'),
        ),
      ).toEqual([expect.stringContaining(`-${cursor}-`)])
    },
  )

  it.each([
    [undefined, ''],
    [{ primary: 'teal' }, 'initial'],
    [{ primary: 'teal', primaryFocus: 'navy' }, 'initial', 'navy'],
  ])(
    'leaves out what the theme has for its own primary with %p',
    (colors, own, focus = own) => {
      const { getByRole } = render(<Button colors={colors}>Save</Button>)
      const { style } = getByRole('button')
      expect(style.getPropertyValue('--primaryHover')).toBe(own)
      expect(style.getPropertyValue('--primaryActive')).toBe(own)
      expect(style.getPropertyValue('--primaryFocus')).toBe(focus)
    },
  )

  it.each([
    [{ error: 'maroon' }, 'maroon'],
    [{ error: 'maroon', errorSolid: 'red' }, 'red'],
  ])('is filled with the error color of %p: %s', (colors, solid) => {
    const { getByRole } = render(
      <Button colors={colors} danger>
        Delete
      </Button>,
    )
    expect(getByRole('button').style.getPropertyValue('--errorSolid')).toBe(
      solid,
    )
  })

  it.each([
    ['sm', '20px', '5px'],
    ['md', '20px', '9px'],
    ['lg', '24px', '11px'],
    ['xl', '24px', '11px'],
  ] as const)(
    'one of %s is as tall as its line of %s and %s over and under it',
    (size, line, room) => {
      const { getByRole } = render(<Button size={size}>Save</Button>)
      const button = getByRole('button')
      expect(classesOf(button, 'line-height-')[0]).toContain(line)
      expect(classesOf(button, 'padding-top-')[0]).toContain(room)
      // One that is given a height of its own can be smaller
      expect(classesOf(button, 'min-height-')).toEqual([])
    },
  )

  it('has less room beside an icon', () => {
    const { getByRole, rerender } = render(<Button>Save</Button>)
    const before = () => classesOf(getByRole('button'), 'padding-left-')[0]
    expect(before()).toContain('15px')
    rerender(<Button icon={<svg />}>Save</Button>)
    expect(before()).toContain('11px')
    rerender(<Button loading>Save</Button>)
    expect(before()).toContain('11px')
  })
})
