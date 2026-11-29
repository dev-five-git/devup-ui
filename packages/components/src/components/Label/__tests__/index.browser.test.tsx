import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Label } from '../index'

describe('Label', () => {
  it('renders a label, a required one and a disabled one', () => {
    expect(render(<Label>Email</Label>).container).toMatchSnapshot()
    expect(render(<Label required>Email</Label>).container).toMatchSnapshot()
    expect(render(<Label disabled>Email</Label>).container).toMatchSnapshot()
  })

  it('names the field it points to', () => {
    const { getByLabelText } = render(
      <>
        <Label htmlFor="email">Email</Label>
        <input id="email" />
      </>,
    )

    expect(getByLabelText('Email')).toHaveAttribute('id', 'email')
  })

  it('names the field it wraps', () => {
    const { getByRole } = render(
      <Label>
        Agree
        <input type="checkbox" />
      </Label>,
    )

    expect(getByRole('checkbox', { name: 'Agree' })).toBeInTheDocument()
  })

  it('keeps the required asterisk out of the name', () => {
    const { container, getByRole } = render(
      <>
        <Label htmlFor="name" required>
          Name
        </Label>
        <input id="name" required />
      </>,
    )

    expect(getByRole('textbox', { name: 'Name' })).toBeRequired()
    expect(container.querySelector('[aria-hidden]')?.textContent).toBe('*')
  })

  it('shows no asterisk unless required', () => {
    const { container } = render(<Label>Name</Label>)

    expect(container.querySelector('[aria-hidden]')).toBeNull()
  })

  it('marks a disabled label', () => {
    const { container } = render(<Label disabled>Name</Label>)

    expect(container.querySelector('label')).toHaveAttribute('data-disabled')
    expect(
      render(<Label>Name</Label>).container.querySelector('label'),
    ).not.toHaveAttribute('data-disabled')
  })

  it('takes class names, colors, typography, native props and a ref', () => {
    const ref = createRef<HTMLLabelElement>()
    const { container } = render(
      <Label
        ref={ref}
        className="outer"
        classNames={{ required: 'required' }}
        colors={{ text: 'red', required: 'blue', disabledText: 'gray' }}
        data-testid="label"
        htmlFor="field"
        id="label"
        required
        typography="body"
      >
        Name
      </Label>,
    )

    expect(ref.current?.tagName).toBe('LABEL')
    expect(ref.current?.id).toBe('label')
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('for', 'field')
    expect(ref.current).toHaveAttribute('data-testid', 'label')
    expect(ref.current?.getAttribute('style')).toContain('--text: red')
    expect(ref.current?.getAttribute('style')).toContain('--required: blue')
    expect(ref.current?.getAttribute('style')).toContain('--disabledText: gray')
    expect(container.querySelector('.required')?.textContent).toBe('*')
  })
})
