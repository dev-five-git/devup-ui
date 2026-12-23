import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render, userEvent } from 'bun-test-env-dom'

import {
  Stepper,
  StepperContainer,
  StepperDecreaseButton,
  StepperIncreaseButton,
  StepperInput,
} from '..'

describe('Stepper', () => {
  it('should render', () => {
    const { container } = render(
      <Stepper>
        <StepperContainer>
          <StepperDecreaseButton />
          <StepperInput />
          <StepperIncreaseButton />
        </StepperContainer>
      </Stepper>,
    )
    expect(container).toMatchSnapshot()
  })

  it('should throw error if children are used outside of StepperProvider', () => {
    expect(() => {
      render(<StepperInput />)
    }).toThrow('useStepper must be used within a StepperProvider')
  })

  it('should call onValueChange when value is changed', () => {
    const onValueChange = mock()
    const { container } = render(
      <Stepper onValueChange={onValueChange}>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </Stepper>,
    )
    const increaseButton = container.querySelector(
      '[aria-label="Increase button"]',
    )!
    fireEvent.click(increaseButton)
    expect(onValueChange).toHaveBeenCalledWith(1)
  })

  it('should change inner value when onValueChange is not provided', async () => {
    const { container } = render(
      <Stepper>
        <StepperInput />
      </Stepper>,
    )
    const input = container.querySelector('[aria-label="Stepper value"]')!
    await userEvent.type(input, '10')
    expect(input).toHaveAttribute('data-value', '10')
  })

  it('should not change inner value by clicking the number when type is text', () => {
    const { container } = render(
      <Stepper type="text">
        <StepperInput />
      </Stepper>,
    )
    const input = container.querySelector('[aria-label="Stepper value"]')
    expect(input?.nodeName).toBe('OUTPUT')
    expect(input).toHaveAttribute('data-value', '0')
    expect(input).not.toHaveAttribute('type')
    expect(input).not.toHaveAttribute('readonly')
    expect(input).not.toHaveAttribute('value')
  })

  it('should have disabled decrease button when value is at min', () => {
    const { container } = render(
      <Stepper>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </Stepper>,
    )
    const decreaseButton = container.querySelector(
      '[aria-label="Decrease button"]',
    )
    // Initial value is 0 (min), so decrease button should be disabled
    expect(decreaseButton).toBeDisabled()
  })

  it('should have disabled increase button when value is at max', async () => {
    const { container } = render(
      <Stepper>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </Stepper>,
    )
    const increaseButton = container.querySelector(
      '[aria-label="Increase button"]',
    )
    const input = container.querySelector('[aria-label="Stepper value"]')!
    await userEvent.type(input, '100')
    expect(increaseButton).toBeDisabled()
  })

  it('should export components', async () => {
    const index = await import('../index')
    expect({ ...index }).toEqual({
      Stepper: expect.any(Function),
      StepperContainer: expect.any(Object),
      StepperDecreaseButton: expect.any(Object),
      StepperIncreaseButton: expect.any(Object),
      StepperInput: expect.any(Object),
      useStepper: expect.any(Function),
    })
  })

  it('should increase value when increase button is clicked', () => {
    const { container } = render(
      <Stepper>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </Stepper>,
    )
    const increaseButton = container.querySelector(
      '[aria-label="Increase button"]',
    )
    fireEvent.click(increaseButton!)
    expect(
      container.querySelector('[aria-label="Stepper value"]'),
    ).toHaveAttribute('data-value', '1')
  })

  it('should decrease value when decrease button is clicked', () => {
    const { container } = render(
      <Stepper defaultValue={1}>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </Stepper>,
    )
    const decreaseButton = container.querySelector(
      '[aria-label="Decrease button"]',
    )
    fireEvent.click(decreaseButton!)
    expect(
      container.querySelector('[aria-label="Stepper value"]'),
    ).toHaveAttribute('data-value', '0')
  })

  const digits = (element: HTMLElement) =>
    element.style.getPropertyValue('--stepperDigits')

  it.each([
    ['its most', {}, '3'],
    ['its least', { max: 0, min: -1000 }, '5'],
    // Where nothing ends it, as the number itself
    ['itself', { defaultValue: 42, max: Infinity, min: -Infinity }, '2'],
  ])('has room for a number as long as %s', (_, props, length) => {
    const { getByLabelText, rerender } = render(
      <Stepper {...props}>
        <StepperInput />
      </Stepper>,
    )
    expect(digits(getByLabelText('Stepper value'))).toBe(length)
    rerender(
      <Stepper {...props} type="text">
        <StepperInput style={{ color: 'red' }} />
      </Stepper>,
    )
    expect(digits(getByLabelText('Stepper value'))).toBe(length)
    expect(getByLabelText('Stepper value').style.color).toBe('red')
  })

  it.each(['input', 'text'] as const)(
    'cannot be used while it is disabled, of the type %s',
    (type) => {
      const onValueChange = mock()
      const { container, getAllByRole, getByLabelText } = render(
        <Stepper
          defaultValue={3}
          disabled
          onValueChange={onValueChange}
          type={type}
        >
          <StepperContainer>
            <StepperDecreaseButton />
            <StepperInput />
            <StepperIncreaseButton />
          </StepperContainer>
        </Stepper>,
      )
      for (const button of getAllByRole('button')) {
        expect(button).toBeDisabled()
        fireEvent.click(button)
      }
      expect(onValueChange).not.toHaveBeenCalled()
      const number = getByLabelText('Stepper value')
      if (type === 'input') expect(number).toBeDisabled()
      else expect(number).toHaveAttribute('data-disabled', 'true')
      expect(container).toMatchSnapshot()
    },
  )

  it('keeps class names of its own and those it is given', () => {
    const { container, getAllByRole, getByLabelText, getByRole } = render(
      <Stepper>
        <StepperContainer className="field" colors={{ primary: 'green' }}>
          <StepperDecreaseButton className="less" />
          <StepperInput
            className="number"
            classNames={{ errorMessage: 'wrong' }}
            error
            errorMessage="Too few"
          />
          <StepperIncreaseButton className="more" />
        </StepperContainer>
      </Stepper>,
    )
    const [less, more] = getAllByRole('button')
    expect(less).toHaveClass('less')
    expect(more).toHaveClass('more')
    expect(less.className).toContain('width-0-40px')
    expect(more.className).toContain('width-0-40px')
    expect(getByLabelText('Stepper value')).toHaveClass('number')
    // Under all of the field, not under the number alone
    expect(getByRole('alert')).toHaveClass('wrong')
    expect(getByRole('alert').className).toContain('order-0-1-')
    const field = container.querySelector<HTMLElement>('.field')!
    expect(field.style.getPropertyValue('--primary')).toBe('green')
    expect(field.style.getPropertyValue('--primaryFocus')).toBe('initial')
  })
})
