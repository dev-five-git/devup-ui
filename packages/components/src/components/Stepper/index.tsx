'use client'

import { css, Flex } from '@devup-ui/react'
import clsx from 'clsx'
import {
  ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  useContext,
  useState,
} from 'react'

import { Button } from '../Button'
import { Input } from '../Input'
import { IconMinus } from './IconMinus'
import { IconPlus } from './IconPlus'

type StepperContextType = {
  value: number
  setValue: (value: number) => void
  min: number
  max: number
  type: 'input' | 'text'
}

const StepperContext = createContext<StepperContextType | null>(null)

const stepButton = css({
  p: '0',
  boxSize: '28px',
  borderRadius: '4px',
  selectors: {
    // A browser takes one that is disabled as pressed as well
    '&:active:not(:disabled)': {
      bg: 'var(--primary, light-dark(#674DC7, #8163E1))',
      // Dark on it in light, it could hardly be seen
      color: 'light-dark(#FFF, var(--text, #F6F6F6))',
    },
  },
  _disabled: {
    color: 'var(--base10, var(--negative10, light-dark(#0000001A, #FFFFFF1A)))',
  },
  // A touch leaves hover behind
  _media: {
    '(hover: hover)': {
      selectors: {
        '&:hover:not(:active, :disabled)': {
          bg: 'var(--secondary, light-dark(#E3E0F2, #272331))',
        },
      },
    },
  },
})

// As large as the button with the line around it
const stepIcon = css({ m: '-1px', color: 'inherit' })

export const useStepper = () => {
  const context = useContext(StepperContext)
  if (!context) {
    throw new Error('useStepper must be used within a StepperProvider')
  }
  return context
}

type StepperProps = {
  children?: React.ReactNode
  defaultValue?: number
  value?: number
  onValueChange?: (value: number) => void
  min?: number
  max?: number
  type?: 'input' | 'text'
}

function Stepper({
  children,
  defaultValue,
  value: valueProp,
  onValueChange,
  min = 0,
  max = 100,
  type = 'input',
}: StepperProps) {
  const within = (number: number) => Math.min(Math.max(number, min), max)
  const [value, setValue] = useState(() => within(defaultValue ?? 0))

  const handleChange = (nextValue: number) => {
    const sanitized = within(nextValue)
    if (valueProp === undefined) setValue(sanitized)
    onValueChange?.(sanitized)
  }

  return (
    <StepperContext.Provider
      value={{
        value: valueProp ?? value,
        setValue: handleChange,
        min,
        max,
        type,
      }}
    >
      {children}
    </StepperContext.Provider>
  )
}

// forwardRef: React 18 does not pass `ref` to a function component as a prop
const StepperContainer = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(function StepperContainer(props, ref) {
  const readOnly = useContext(StepperContext)?.type === 'text'
  return (
    <Flex
      ref={ref}
      alignItems="center"
      gap={readOnly ? '20px' : '8px'}
      styleOrder={1}
      {...props}
    />
  )
})

const StepperDecreaseButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof Button>
>(function StepperDecreaseButton(
  { onClick, disabled: disabledProp, ...props },
  ref,
) {
  const stepper = useStepper()
  const { value, min } = stepper
  const disabled = value <= min
  return (
    <Button
      aria-label="Decrease button"
      className={stepButton}
      {...props}
      ref={ref}
      disabled={disabled || disabledProp}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented) stepper.setValue(value - 1)
      }}
    >
      <IconMinus className={stepIcon} />
    </Button>
  )
})

const StepperIncreaseButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof Button>
>(function StepperIncreaseButton(
  { onClick, disabled: disabledProp, ...props },
  ref,
) {
  const stepper = useStepper()
  const { value, max } = stepper
  const disabled = value >= max
  return (
    <Button
      aria-label="Increase button"
      className={stepButton}
      {...props}
      ref={ref}
      disabled={disabled || disabledProp}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented) stepper.setValue(value + 1)
      }}
    >
      <IconPlus className={stepIcon} />
    </Button>
  )
})

type StepperInputProps = ComponentPropsWithoutRef<typeof Input>

const notEditableClass = css({
  p: '0',
  border: 'none',
  // The button after it stays where it is as it changes
  fontVariantNumeric: 'tabular-nums',
  w: 'fit-content',
  h: 'fit-content',
  styleOrder: 3,
})

const stepperValueClass = css({
  styleOrder: 2,
  w: '60px',
  color: 'var(--text, light-dark(#272727, #F6F6F6))',
  fontSize: ['14px', null, null, null, '15px'],
  letterSpacing: ['-0.02em', null, null, null, '-0.03em'],
  lineHeight: '1.2',
  textAlign: 'center',
  borderRadius: '6px',
  selectors: {
    '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
      display: 'none',
    },
  },
})

// Smaller than an Input is by itself
const stepperFieldClass = css({
  styleOrder: 2,
  // Firefox shows arrows of its own otherwise
  appearance: 'textfield',
  h: '42px',
  px: '12px',
  py: '0',
  // Room for four digits of the larger text it has there
  _supports: { '(-webkit-touch-callout: none)': { px: '8px' } },
})

/** The props a read-only value can take: the ones every element has, not those only an input has */
function outputProps(props: StepperInputProps) {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([name]) =>
        name.startsWith('data-') ||
        name.startsWith('aria-') ||
        ['id', 'style', 'title', 'lang', 'dir', 'hidden', 'role'].includes(
          name,
        ),
    ),
  )
}

/** The ref is the `<input>`, or the `<output>` of a `type="text"` stepper */
const StepperInput = forwardRef<HTMLElement, StepperInputProps>(
  function StepperInput(
    { className, onChange, onBlur, onKeyDown, ...props },
    ref,
  ) {
    const stepper = useStepper()
    const { value, type, min, max } = stepper
    // What is typed while it is no number within the bounds, as on the way to one: "-", or "1" of "15" from 5 on
    const [draft, setDraft] = useState<string>()
    const settle = () => {
      setDraft(undefined)
      if (draft) stepper.setValue(Number(draft))
    }

    if (type === 'text')
      return (
        <output
          ref={ref as React.Ref<HTMLOutputElement>}
          aria-label="Stepper value"
          className={clsx(stepperValueClass, notEditableClass, className)}
          data-value={value}
          {...outputProps(props)}
        >
          {Number(value).toString()}
        </output>
      )

    return (
      <Input
        aria-label="Stepper value"
        className={clsx(stepperValueClass, stepperFieldClass, className)}
        data-value={value}
        max={max}
        min={min}
        {...props}
        ref={ref as React.Ref<HTMLInputElement>}
        allowClear={false}
        onBlur={(e) => {
          onBlur?.(e)
          settle()
        }}
        onChange={(e) => {
          onChange?.(e)
          if (e.defaultPrevented) return
          const { value: text } = e.target
          const number = Number(text)
          const settled = text !== '' && number >= min && number <= max
          setDraft(settled ? undefined : text)
          if (settled) stepper.setValue(number)
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (e.key === 'Enter' && !e.defaultPrevented) settle()
        }}
        type="number"
        // Fix prefix 0 issue
        value={draft ?? value.toString()}
      />
    )
  },
)
export {
  Stepper,
  StepperContainer,
  StepperDecreaseButton,
  StepperIncreaseButton,
  StepperInput,
}
