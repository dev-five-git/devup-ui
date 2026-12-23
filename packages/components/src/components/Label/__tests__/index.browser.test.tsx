import { describe, expect, it } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Label } from '../index'

describe('Label', () => {
  it('renders a label', () => {
    expect(
      render(<Label htmlFor="name">Name</Label>).container,
    ).toMatchSnapshot()
  })

  it('renders a label with help', () => {
    const { container, getByRole } = render(
      <Label help="Shown to other users" htmlFor="name">
        Name
      </Label>,
    )
    const tooltip = container.querySelector('[role=tooltip]')
    getByRole('button', { name: 'Help' }).removeAttribute('aria-describedby')
    tooltip?.removeAttribute('id')

    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('names its field without the help', () => {
    const { getByRole } = render(
      <>
        <Label help="Shown to other users" htmlFor="name">
          Name
        </Label>
        <input id="name" />
      </>,
    )

    expect(getByRole('textbox', { name: 'Name' })).toHaveAttribute('id', 'name')
  })

  it('names a field it wraps', () => {
    const { getByRole } = render(
      <Label>
        Name <input />
      </Label>,
    )

    expect(getByRole('textbox', { name: 'Name' })).toBeInTheDocument()
  })

  it('shows its help from the info icon', () => {
    const { getByRole, queryByRole } = render(
      <Label help="Shown to other users" helpLabel="About the name">
        Name
      </Label>,
    )

    expect(queryByRole('tooltip')).toBeNull()
    fireEvent.focus(getByRole('button', { name: 'About the name' }))
    expect(getByRole('tooltip')).toHaveTextContent('Shown to other users')
  })

  it.each([
    [undefined, 'top', 'center'],
    ['right', 'right', 'center'],
    ['bottom-start', 'bottom', 'start'],
  ] as const)('places its help on the %s', (helpPlacement, side, align) => {
    const { getByText } = render(
      <Label help="Shown to other users" helpPlacement={helpPlacement}>
        Name
      </Label>,
    )
    const bubble = getByText('Shown to other users').parentElement

    expect(bubble).toHaveAttribute('data-side', side)
    expect(bubble).toHaveAttribute('data-align', align)
  })

  it.each([undefined, 'Shown to other users'])(
    'gives the label its props and ref with help %p',
    (help) => {
      const ref = createRef<HTMLLabelElement>()
      render(
        <Label
          ref={ref}
          className="label"
          colors={{ text: 'red' }}
          data-testid="label"
          help={help}
          htmlFor="name"
          id="name-label"
        >
          Name
        </Label>,
      )

      expect(ref.current?.tagName).toBe('LABEL')
      expect(ref.current).toHaveClass('label')
      expect(ref.current).toHaveAttribute('for', 'name')
      expect(ref.current).toHaveAttribute('id', 'name-label')
      expect(ref.current).toHaveAttribute('data-testid', 'label')
      expect(ref.current?.getAttribute('style')).toContain('--text: red')
    },
  )

  it('has a star that is not a part of its name', () => {
    const { container, getByRole, rerender } = render(
      <>
        <Label htmlFor="name" required>
          Name
        </Label>
        <input id="name" required />
      </>,
    )
    expect(getByRole('textbox')).toHaveAccessibleName('Name')
    expect(container.querySelector('label span')).toHaveTextContent('*')
    rerender(<Label htmlFor="name">Name</Label>)
    expect(container.querySelector('label')).toHaveTextContent(/^Name$/)
  })

  it('takes class names and a color for its icon', () => {
    const { container, getByRole } = render(
      <Label
        classNames={{ container: 'container', icon: 'icon' }}
        colors={{ icon: 'blue' }}
        help="Shown to other users"
      >
        Name
      </Label>,
    )
    const icon = getByRole('button', { name: 'Help' })

    expect(container.firstElementChild).toHaveClass('container')
    expect(icon).toHaveClass('icon')
    expect(icon.getAttribute('style')).toContain('--inputIcon: blue')
  })
})
