import { DevupThemeTypography } from '@devup-ui/react'
import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render, userEvent } from 'bun-test-env-dom'

import { Textarea } from '..'

describe('Textarea', () => {
  it('has its own colors when it is disabled, which Safari on iOS draws at 40%', () => {
    const { container } = render(<Textarea disabled />)
    expect(container.querySelector('textarea')).toHaveClass(
      'opacity-0-1-_a__c_disabled-1',
    )
  })

  it('should render with default props', () => {
    const { container } = render(<Textarea />)
    expect(container).toMatchSnapshot()
  })

  it('should render with placeholder', () => {
    const { container } = render(<Textarea placeholder="Enter text..." />)
    expect(container.querySelector('textarea')).toHaveAttribute(
      'placeholder',
      'Enter text...',
    )
  })

  it('should render with default value', () => {
    const { container } = render(<Textarea defaultValue="Default text" />)
    expect(container.querySelector('textarea')?.value).toBe('Default text')
  })

  it('should render with disabled prop', () => {
    const { container } = render(<Textarea disabled />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('textarea')).toHaveAttribute('disabled')
  })

  it('should render error style when error is true', () => {
    const { container } = render(<Textarea error />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('textarea')).toHaveClass(
      'border-color-0-var_lp_--error_cm_light-dark_lp__h_DB0F50_cm__h_FA6F84_rp__rp_--1',
    )
  })

  it('should render with error message', () => {
    const { container } = render(
      <Textarea error errorMessage="Error message" id="field" />,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('[role="alert"]')).toBeInTheDocument()
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Error message',
    )
  })

  it('should not render error message when error is false', () => {
    const { container } = render(<Textarea errorMessage="Error message" />)
    expect(container.querySelector('[role="alert"]')).not.toBeInTheDocument()
  })

  it('should render with aria-invalid when error is true', () => {
    const { container } = render(<Textarea error />)
    expect(container.querySelector('textarea')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('should not have aria-invalid when error is false', () => {
    const { container } = render(<Textarea />)
    expect(
      container.querySelector('textarea')?.hasAttribute('aria-invalid'),
    ).toBe(false)
  })

  it('should render with custom rows', () => {
    const { container } = render(<Textarea rows={6} />)
    expect(container.querySelector('textarea')).toHaveAttribute('rows', '6')
  })

  it('should pass colors prop', () => {
    const { container } = render(
      <Textarea
        colors={{
          primary: 'red',
          error: 'blue',
          text: 'green',
        }}
        error
        errorMessage="wrong"
      />,
    )
    // On the container, so the message sees them too
    const root = container.firstElementChild
    expect(root).toHaveStyle({
      '--primary': 'red',
      '--error': 'blue',
      '--text': 'green',
    })
    for (const part of [
      container.querySelector('textarea'),
      container.querySelector('[role="alert"]'),
    ])
      expect(part?.closest('[style*="--error"]')).toBe(root)
  })

  it('should have typography when typography is provided', () => {
    const { container } = render(
      <Textarea typography={'inlineLabelS' as keyof DevupThemeTypography} />,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('textarea')).toHaveClass('typo-inlineLabelS')
  })

  it('should pass className prop', () => {
    const { container } = render(<Textarea className="custom-class" />)
    expect(container.querySelector('textarea')).toHaveClass('custom-class')
  })

  it('should pass classNames.container prop', () => {
    const { container } = render(
      <Textarea classNames={{ container: 'container-class' }} />,
    )
    expect(container.firstChild).toHaveClass('container-class')
  })

  it('should pass classNames.textarea prop', () => {
    const { container } = render(
      <Textarea classNames={{ textarea: 'textarea-class' }} />,
    )
    expect(container.querySelector('textarea')).toHaveClass('textarea-class')
  })

  it('should pass classNames.errorMessage prop', () => {
    const { container } = render(
      <Textarea
        classNames={{ errorMessage: 'error-class' }}
        error
        errorMessage="Error"
        id="field"
      />,
    )
    expect(container.querySelector('[role="alert"]')).toHaveClass('error-class')
  })

  it('should handle onChange event', async () => {
    let value = ''
    const { container } = render(
      <Textarea onChange={(e) => (value = e.target.value)} />,
    )
    await userEvent.type(container.querySelector('textarea')!, 'new value')
    expect(value).toBe('new value')
  })

  it('should render full width by default', () => {
    const { container } = render(<Textarea />)
    expect(container.querySelector('textarea')).toHaveClass(
      'width-0-100_pc_--1',
    )
  })

  it.each([
    [undefined, true],
    ['inlineLabelS', false],
  ])(
    'sets its own size of text with the typography %p: %p',
    (typography, own) => {
      const { container } = render(
        <Textarea typography={typography as keyof DevupThemeTypography} />,
      )
      const names = container.querySelector('textarea')!.className
      expect(/(?:^| )font-size-/.test(names)).toBe(own)
      expect(/(?:^| )line-height-/.test(names)).toBe(own)
    },
  )

  it('takes a background of its own, not that of the page', () => {
    const { container } = render(<Textarea colors={{ background: 'ivory' }} />)
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--textareaBackground')).toBe('ivory')
    expect(root.style.getPropertyValue('--background')).toBe('')
  })

  it.each([
    [undefined, undefined],
    [2, undefined],
    [3, 6],
  ])(
    'with the rows %p and at most %p has three rows without them',
    (rows, maxRows) => {
      const { container, getByRole } = render(
        <Textarea maxRows={maxRows} rows={rows} />,
      )
      const names = [...getByRole('textbox').classList]
      const vars = (container.firstElementChild as HTMLElement).style
      expect(names.some((name) => name.startsWith('max-height-'))).toBe(
        maxRows !== undefined,
      )
      expect(vars.getPropertyValue('--textareaRows')).toBe(String(rows ?? 3))
      expect(vars.getPropertyValue('--textareaMaxRows')).toBe(
        String(maxRows ?? ''),
      )
    },
  )

  it.each([
    [undefined, '2', '5'],
    [500, '2/500', '5/500'],
  ])('counts its text with a limit of %p', (maxLength, before, after) => {
    const onChange = mock()
    const { container, getByRole } = render(
      <form>
        <Textarea
          defaultValue="ab"
          maxLength={maxLength}
          onChange={onChange}
          showCount
        />
      </form>,
    )
    const field = getByRole('textbox')
    expect(field).toHaveAccessibleDescription(before)
    fireEvent.change(field, { target: { value: 'abcde' } })
    expect(field).toHaveAccessibleDescription(after)
    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.reset(container.querySelector('form')!)
    expect(field).toHaveAccessibleDescription(before)
  })

  it('counts the text it is given, beside what is wrong with it', () => {
    const { getByRole, rerender } = render(
      <Textarea error errorMessage="Too short" showCount value="ab" />,
    )
    const field = getByRole('textbox')
    expect(field).toHaveAccessibleDescription('Too short 2')
    expect(getByRole('alert').parentElement?.textContent).toBe('Too short2')
    rerender(<Textarea showCount value="abc" />)
    expect(field).toHaveAccessibleDescription('3')
  })

  // What the theme has for focus belongs to its own primary color
  it.each([
    [{ focusRing: 'plum' }, 'plum'],
    [{ primary: 'green' }, 'initial'],
    [undefined, ''],
  ])('has a ring with focus after the colors %p', (colors, ring) => {
    const { container } = render(<Textarea colors={colors} />)
    expect(
      (container.firstElementChild as HTMLElement).style.getPropertyValue(
        '--primaryFocus',
      ),
    ).toBe(ring)
  })
})
