import { DevupThemeTypography } from '@devup-ui/react'
import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render, userEvent } from 'bun-test-env-dom'

import { IconSearch } from '../../../utils/icons'
import { ClearButton, Input } from '..'
import { Controlled } from '../Controlled'

describe('Input', () => {
  it('should render with default props', () => {
    const { container } = render(<Input />)
    expect(container).toMatchSnapshot()
  })

  it('should render with disabled prop', () => {
    const { container } = render(<Input disabled />)
    expect(container).toMatchSnapshot()
  })

  it('has its own colors when it is disabled, which Safari on iOS draws at 40%', () => {
    const { container } = render(<Input disabled />)
    expect(container.querySelector('input')).toHaveClass(
      'opacity-0-1-_a__c_disabled-1',
    )
  })

  it('should render with allowClear prop', () => {
    const { container } = render(<Input allowClear defaultValue="a" />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toHaveClass(
      'padding-right-0-calc_lp_35px_s__pl__s_var_lp_--inputEnd_rp__rp_--1',
    )
  })

  it('should not have padding right when allowClear is false', () => {
    const { container } = render(<Input allowClear={false} />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).not.toHaveClass(
      'padding-right-0-calc_lp_35px_s__pl__s_var_lp_--inputEnd_rp__rp_--1',
    )
  })

  it('should show clear button when value is not empty', () => {
    const { container } = render(<Input defaultValue="test" />)
    expect(container.querySelector('button')).toBeInTheDocument()
  })

  it('should not show clear button when value is empty', () => {
    const { container } = render(<Input />)
    expect(container).toMatchSnapshot()
  })

  it('should be able to clear value by clicking clear button', () => {
    const { container } = render(<Input allowClear defaultValue="test" />)
    expect(container.querySelector('button')).toBeInTheDocument()
    fireEvent.click(container.querySelector('button')!)
    expect(container.querySelector('input')!.value).toBe('')
  })

  it('should be able to render with icon', () => {
    const { container } = render(
      <Input icon={<IconSearch data-testid="icon" />} />,
    )
    expect(container.querySelector('[data-testid="icon"]')).toBeInTheDocument()
  })

  it('should render error style when error is true', () => {
    const { container } = render(<Input error />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toHaveClass(
      'border-color-0-var_lp_--error_cm_light-dark_lp__h_DB0F50_cm__h_FA6F84_rp__rp_--1',
    )
  })

  it('should be able to render with error message', () => {
    const { container } = render(
      <Input error errorMessage="Error message" id="field" />,
    )
    expect(container.querySelector('[role="alert"]')).toBeInTheDocument()
  })

  it('should pass colors prop', () => {
    const { container } = render(
      <Input
        colors={{
          primary: 'red',
          error: 'blue',
          text: 'green',
        }}
        error
        errorMessage="wrong"
        icon={<svg />}
      />,
    )
    // On the container, so the icon, the clear button and the message see them too
    const root = container.firstElementChild
    expect(root).toHaveStyle({
      '--primary': 'red',
      '--error': 'blue',
      '--text': 'green',
    })
    for (const part of [
      container.querySelector('input'),
      container.querySelector('[role="alert"]'),
    ])
      expect(part?.closest('[style*="--error"]')).toBe(root)
  })

  it('should have typography when typography is provided', () => {
    const { container } = render(
      <Input typography={'inlineLabelS' as keyof DevupThemeTypography} />,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('input')).toHaveClass('typo-inlineLabelS')
  })

  it('should pass className prop to error message component', () => {
    const { container } = render(
      <Input
        classNames={{
          errorMessage: 'error-message',
        }}
        error
        errorMessage="Error message"
        id="field"
      />,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('[role="alert"]')).toHaveClass(
      'error-message',
    )
  })

  it('keeps the focus in the field while its clear button is pressed', () => {
    const { container, getByRole } = render(<Input defaultValue="Text" />)
    const button = getByRole('button', { name: 'Clear' })
    expect(fireEvent.mouseDown(button)).toBe(false)
    fireEvent.click(button)
    expect(container.querySelector('input')).toHaveFocus()
  })

  it('leaves a press on its icon to the field under it', () => {
    const { container } = render(<Input icon={<IconSearch />} />)
    expect(container.querySelector('[aria-hidden="true"]')!.className).toMatch(
      /(?:^| )pointer-events-0-none-/,
    )
  })

  it('should pass className prop to icon component', () => {
    const { container } = render(
      <Input
        classNames={{
          icon: 'icon',
        }}
        icon={<IconSearch />}
      />,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('icon')
  })

  it('should pass props to ClearButton component', async () => {
    const { container } = render(<ClearButton />)
    expect(container).toMatchSnapshot()
    const clearButton = container.querySelector('[aria-label="Clear"]')
    expect(clearButton).toBeInTheDocument()
  })

  it('should render disabled icon style when disabled is true', () => {
    const { container } = render(<Input disabled icon={<IconSearch />} />)
    expect(container).toMatchSnapshot()
    expect(
      container.querySelector('[aria-hidden="true"]')?.className,
    ).toContain('--inputDisabledText')
  })

  // Note: fireEvent.change doesn't trigger React's onChange in Happy-DOM
  // This is tested indirectly via onClear test and Controlled component tests
  it('should call onChange prop when it is provided and value is changed', async () => {
    const onChange = mock()
    const { container } = render(<Input onChange={onChange} value="" />)
    await userEvent.type(container.querySelector('input')!, 'test')

    expect(onChange).toHaveBeenCalledWith(expect.any(Object))
  })

  it('should call onClear props when click clear button', async () => {
    const onClear = mock()
    const { container } = render(<Input onClear={onClear} />)

    await userEvent.type(container.querySelector('input')!, 'test')
    fireEvent.click(container.querySelector('[aria-label="Clear"]')!)
    expect(onClear).toHaveBeenCalled()
    expect(container.querySelector('input')!.value).toBe('')
  })
})

describe('Controlled Input', () => {
  it('should render with value', () => {
    const { container } = render(<Controlled />)
    expect(container).toMatchSnapshot()
  })

  it('should update value when it is changed', () => {
    const { container } = render(<Controlled />)
    fireEvent.change(container.querySelector('input')!, {
      target: { value: 'test' },
    })
    expect(container.querySelector('input')!.value).toBe('test')
  })

  it('should update value when typing with userEvent', async () => {
    const { container } = render(<Controlled />)
    await userEvent.type(container.querySelector('input')!, 'hello')
    expect(container.querySelector('input')!.value).toBe('hello')
  })

  it('should clear value when clear button is clicked', () => {
    // Use Input with defaultValue since fireEvent.change doesn't trigger React's onChange in Happy-DOM
    const { container } = render(<Input defaultValue="test" />)
    expect(container.querySelector('[aria-label="Clear"]')).toBeInTheDocument()
    fireEvent.click(container.querySelector('[aria-label="Clear"]')!)
    expect(container.querySelector('input')!.value).toBe('')
  })
})
