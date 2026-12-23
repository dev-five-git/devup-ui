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

  it.each([
    ['input', '8px'],
    ['text', '20px'],
  ] as const)('of the type %s is %s away from its buttons', (type, gap) => {
    const { container } = render(
      <Stepper type={type}>
        <StepperContainer />
      </Stepper>,
    )
    expect(container.firstElementChild?.className).toContain(`gap-0-${gap}`)
  })
})
