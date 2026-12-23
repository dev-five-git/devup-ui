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

describe('Button looks', () => {
  it.each([
    ['primary', '#FFFFFF'],
    ['default', ''],
  ] as const)('has a spinner on a %s one in %p', (variant, color) => {
    const { container } = render(
      <Button loading variant={variant}>
        Save
      </Button>,
    )
    const spinner = container.querySelector<HTMLElement>('[role=presentation]')!
    expect(spinner).toHaveAttribute('aria-hidden', 'true')
    expect(spinner.style.getPropertyValue('--primary')).toBe(color)
  })

  it.each([
    [{ loading: true }, true],
    [{ disableWhileLoading: false, loading: true }, false],
    [{ disabled: true, loading: true }, false],
    [{ disabled: true }, false],
    [{}, false],
  ])('is faded with %p: %p', (props, faded) => {
    const { getByRole } = render(<Button {...props}>Save</Button>)
    expect(
      [...getByRole('button').classList].some((name) =>
        name.startsWith('opacity-'),
      ),
    ).toBe(faded)
  })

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
    [undefined, false],
    [{ primary: 'teal' }, true],
  ])('derives its hover from the primary it is given: %p', (colors, own) => {
    const { getByRole } = render(<Button colors={colors}>Save</Button>)
    const { style } = getByRole('button')
    for (const name of ['--buttonHover', '--buttonActive'])
      expect(style.getPropertyValue(name).includes('var(--primary)')).toBe(own)
  })

  it.each([
    ['primary', 'xl', ['20px', '22px']],
    ['default', 'xl', ['20px', '22px']],
    ['default', 'md', ['18px']],
    ['primary', 'md', []],
  ] as const)(
    'a %s one of %s has room for its text: %p',
    (variant, size, tall) => {
      const { getByRole } = render(
        <Button size={size} variant={variant}>
          Save
        </Button>,
      )
      const button = getByRole('button')
      const heights = (element: Element) =>
        [...element.classList]
          .filter((name) => name.startsWith('min-height-'))
          .map((name) => name.split('-')[3])
      expect(heights(button.firstElementChild!)).toEqual([...tall])
      // One that is given a height of its own can be smaller
      expect(heights(button)).toEqual([])
    },
  )
})
