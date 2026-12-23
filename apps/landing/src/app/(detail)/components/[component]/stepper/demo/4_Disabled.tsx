import {
  Stepper,
  StepperContainer,
  StepperDecreaseButton,
  StepperIncreaseButton,
  StepperInput,
} from '@devup-ui/components'

/**
 * **Disabled**
 * Use `disabled` on the `Stepper` where nothing of it can be used.
 */
export default function Disabled() {
  return (
    <Stepper defaultValue={3} disabled>
      <StepperContainer>
        <StepperDecreaseButton />
        <StepperInput />
        <StepperIncreaseButton />
      </StepperContainer>
    </Stepper>
  )
}
