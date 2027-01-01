import { describe, expect, it, jest, mock } from 'bun:test'
import { act, createEvent, fireEvent, render } from 'bun-test-env-dom'
import { createRef, type MouseEvent } from 'react'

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

  it('has its text on the line of what is beside it, also with an icon', () => {
    const { getByText } = render(<Button icon={<svg />}>Save</Button>)
    expect(classesOf(getByText('Save'), 'align-self-')[0]).toContain('baseline')
  })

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

describe('Button asChild', () => {
  const looksOf = (element: Element) =>
    [...element.classList].filter(
      // What a button has by itself
      (name) =>
        !/^(align-items|display|text-align|text-decoration)-/.test(name),
    )

  it.each([
    [{ variant: 'primary' }],
    [{ icon: <svg />, size: 'lg' }],
    [{ danger: true, ellipsis: true, size: 'sm' }],
    [{ loading: true, disableWhileLoading: false }],
  ] as const)('is a link that looks like a button with %p', (props) => {
    const { container } = render(
      <>
        <Button {...props}>Plans</Button>
        <Button {...props} asChild>
          <a href="#plans">Plans</a>
        </Button>
      </>,
    )
    const [button, link] = container.children

    expect(link.tagName).toBe('A')
    expect(link).toHaveAttribute('href', '#plans')
    expect(link).not.toHaveAttribute('type')
    expect(link).not.toHaveAttribute('disabled')
    expect(link).not.toHaveAttribute('aria-disabled')
    expect(link).toHaveAccessibleName('Plans')
    expect(looksOf(link)).toEqual(looksOf(button))
    expect(link.innerHTML).toBe(button.innerHTML)
  })

  it('is a square with only an icon', () => {
    const { container } = render(
      <>
        <Button aria-label="Home" icon={<svg />} />
        <Button asChild icon={<svg />}>
          <a aria-label="Home" href="#home" />
        </Button>
      </>,
    )
    const [button, link] = container.children

    expect(looksOf(link)).toEqual(looksOf(button))
    expect(link.innerHTML).toBe(button.innerHTML)
  })

  it('has the props of both, and those of the link where both have one', () => {
    const buttonRef = createRef<HTMLButtonElement>()
    const linkRef = createRef<HTMLAnchorElement>()
    const { getByRole } = render(
      <Button
        ref={buttonRef}
        asChild
        className="from-button"
        colors={{ primary: 'teal' }}
        id="button"
        style={{ height: 30, width: 80 }}
        title="Plans and prices"
      >
        <a
          ref={linkRef}
          className="from-link"
          href="#plans"
          id="link"
          style={{ width: 90 }}
        >
          Plans
        </a>
      </Button>,
    )
    const link = getByRole('link')

    expect(link).toHaveClass('from-button', 'from-link')
    expect(link.id).toBe('link')
    expect(link.title).toBe('Plans and prices')
    expect(link.style.getPropertyValue('--primary')).toBe('teal')
    expect([link.style.height, link.style.width]).toEqual(['30px', '90px'])
    expect(buttonRef.current as HTMLElement | null).toBe(link)
    expect(linkRef.current as HTMLElement | null).toBe(link)
  })

  it.each([
    [false, ['link', 'button']],
    [true, ['link']],
  ])(
    'tells the link of a press first, which prevents it: %p',
    (prevents, told) => {
      const calls: string[] = []
      const { getByRole } = render(
        <Button asChild onClick={() => calls.push('button')}>
          <a
            href="#plans"
            onClick={(event) => {
              calls.push('link')
              if (prevents) event.preventDefault()
            }}
          >
            Plans
          </a>
        </Button>,
      )
      fireEvent.click(getByRole('link'))
      expect(calls).toEqual(told)
    },
  )

  it.each([
    [{ disabled: true }, 'not-allowed', true],
    [{ disabled: true, loading: true }, 'not-allowed', true],
    [{ loading: true }, 'wait', false],
  ])(
    'goes nowhere with %p, by a middle click either',
    (props, cursor, faded) => {
      const onClick = mock((event: MouseEvent) => event.preventDefault())
      const { getByRole } = render(
        <Button {...props} asChild onClick={onClick} variant="primary">
          <a href="#plans" onAuxClick={onClick} onClick={onClick}>
            Plans
          </a>
        </Button>,
      )
      const link = getByRole('link')

      for (const name of ['click', 'auxclick']) {
        const event = createEvent(name, link, {
          bubbles: true,
          cancelable: true,
        })
        fireEvent(link, event)
        expect(event.defaultPrevented).toBe(true)
      }
      expect(onClick).not.toHaveBeenCalled()
      expect(link).toHaveAttribute('aria-disabled', 'true')
      // A link is never `:disabled`, and has the look by itself
      const own = (start: string) =>
        classesOf(link, start).filter((name) => name.endsWith('--1'))
      expect(own('cursor-')).toEqual([expect.stringContaining(cursor)])
      expect(own('color-')[0].includes('--inputDisabledText')).toBe(faded)
      expect(own('background-')[0].includes('--inputDisabledBg')).toBe(faded)
      expect(link.className).not.toContain('_c_hover')
    },
  )

  it.each([
    [{}, '--border_cm_light-dark_lp__h_D4D4D9', '--inputBackground'],
    [
      { disabled: true },
      '--border_cm_light-dark_lp__h_E6E6E9',
      'inputDisabledBg',
    ],
    // As the build writes `transparent`
    [{ disabled: true, variant: 'ghost' }, '-_h_0000-', '-_h_0000-'],
  ] as const)(
    'has the line and the background of %p',
    (props, line, behind) => {
      const { getByRole } = render(
        <Button {...props} asChild>
          <a href="#plans">Plans</a>
        </Button>,
      )
      const own = (start: string) =>
        classesOf(getByRole('link'), start).filter((name) =>
          name.endsWith('--1'),
        )
      expect(own('border-color-')).toEqual([expect.stringContaining(line)])
      expect(own('background-')).toEqual([expect.stringContaining(behind)])
    },
  )

  it('refuses a child that is not an element', () => {
    expect(() => render(<Button asChild>Plans</Button>)).toThrow(
      'Button with asChild requires a single element',
    )
  })
})
