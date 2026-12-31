'use client'

import { css, Flex } from '@devup-ui/react'
import {
  ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  useContext,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { IconMinus, IconPlus } from '../../utils/icons'
import { Button } from '../Button'
import { Input, type InputProps } from '../Input'

type StepperContextType = {
  value: number
  setValue: (value: number) => void
  min: number
  max: number
  type: 'input' | 'text'
  disabled: boolean
}

const StepperContext = createContext<StepperContextType | null>(null)

/** An end of the field, of which the line is over it */
const stepButton = css({
  styleOrder: 2,
  bg: 'transparent',
  border: 'none',
  borderRadius: '0',
  boxSize: '40px',
  color: 'var(--text, light-dark(#43434C, #E6E6E9))',
  flexShrink: 0,
  // The icon is in the middle of the button, not on a line of text
  lineHeight: '0',
  p: '0',
  selectors: {
    // A browser takes one that is disabled as pressed as well
    '&:active:not(:disabled)': {
      bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
    },
    // Within the line of the field, where it hides none of the number
    '&:focus-visible': {
      borderRadius: '8px',
      boxShadow: 'none',
      outline:
        '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
      outlineOffset: '-4px',
    },
  },
  _disabled: {
    color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
  },
  // A touch leaves hover behind
  _media: {
    '(hover: hover)': {
      selectors: {
        '&:hover:not(:active, :disabled)': {
          bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
        },
      },
    },
  },
})
const firstButton = css({ styleOrder: 2, borderRadius: '8px 0 0 8px' })
const lastButton = css({ styleOrder: 2, borderRadius: '0 8px 8px 0' })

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
  /** Whether nothing of it can be used */
  disabled?: boolean
}

function Stepper({
  children,
  defaultValue,
  value: valueProp,
  onValueChange,
  min = 0,
  max = 100,
  type = 'input',
  disabled = false,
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
        disabled,
      }}
    >
      {children}
    </StepperContext.Provider>
  )
}

interface StepperContainerProps extends ComponentPropsWithoutRef<'div'> {
  /** Of the field around its parts */
  colors?: Pick<
    NonNullable<InputProps['colors']>,
    | 'primary'
    | 'primaryFocus'
    | 'error'
    | 'text'
    | 'border'
    | 'inputBackground'
    | 'inputDisabledBackground'
    | 'inputDisabledText'
  >
}

/** The field around the parts, which are one with it */
// forwardRef: React 18 does not pass `ref` to a function component as a prop
const StepperContainer = forwardRef<HTMLDivElement, StepperContainerProps>(
  function StepperContainer({ colors, ...props }, ref) {
    const { type, disabled } = useContext(StepperContext) ?? {}
    return (
      <Flex
        ref={ref}
        // The line, over the parts. Both are as tall as those, without what is wrong with the number under them
        _after={{
          border: type === 'text' ? 'none' : '1px solid',
          borderColor: disabled
            ? 'var(--border, light-dark(#E6E6E9, #43434C))'
            : 'var(--border, light-dark(#D4D4D9, #595963))',
          borderRadius: '8px',
          boxSizing: 'border-box',
          content: '""',
          h: '40px',
          inset: '0 0 auto',
          pointerEvents: 'none',
          pos: 'absolute',
          transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
        _before={{
          bg: disabled
            ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
            : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))',
          borderRadius: '8px',
          content: '""',
          h: '40px',
          inset: '0 0 auto',
          pos: 'absolute',
          zIndex: -1,
        }}
        alignItems="center"
        flexWrap="wrap"
        isolation="isolate"
        justifyContent="space-between"
        minW="128px"
        pos="relative"
        selectors={{
          '&:has(input:disabled)::before': {
            bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
          },
          '&:has(input:disabled)::after': {
            borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
          },
          '&:has(input:focus)::after': {
            borderColor:
              'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
            boxShadow:
              '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          },
          '&:has(input[aria-invalid=true])::after': {
            borderColor: 'var(--error, light-dark(#DB0F50, #FA6F84))',
          },
          '&:has(input[aria-invalid=true]:focus)::after': {
            boxShadow:
              '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))',
          },
        }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          // That of the theme belongs to its own `primary`
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
        }}
        w="max-content"
        {...props}
      />
    )
  },
)

const StepperDecreaseButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof Button>
>(function StepperDecreaseButton(
  { onClick, className, disabled: disabledProp, ...props },
  ref,
) {
  const stepper = useStepper()
  const { value, min } = stepper
  const disabled = stepper.disabled || value <= min
  return (
    <Button
      aria-label="Decrease button"
      className={clsx(stepButton, firstButton, className)}
      {...props}
      ref={ref}
      disabled={disabled || disabledProp}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented) stepper.setValue(value - 1)
      }}
    >
      <IconMinus />
    </Button>
  )
})

const StepperIncreaseButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof Button>
>(function StepperIncreaseButton(
  { onClick, className, disabled: disabledProp, ...props },
  ref,
) {
  const stepper = useStepper()
  const { value, max } = stepper
  const disabled = stepper.disabled || value >= max
  return (
    <Button
      aria-label="Increase button"
      className={clsx(stepButton, lastButton, className)}
      {...props}
      ref={ref}
      disabled={disabled || disabledProp}
      onClick={(e) => {
        onClick?.(e)
        if (!e.defaultPrevented) stepper.setValue(value + 1)
      }}
    >
      <IconPlus />
    </Button>
  )
})

type StepperInputProps = ComponentPropsWithoutRef<typeof Input>

const stepperValueClass = css({
  styleOrder: 2,
  // It is as wide with any number, so that the buttons stay where they are
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
  selectors: { '&:lang(ja)': { letterSpacing: '0' } },
  letterSpacing: '-0.02em',
  lineHeight: '20px',
  px: '8px',
  textAlign: 'center',
  w: 'max(48px, calc(var(--stepperDigits) * 0.65em + 16px))',
})

const stepperTextClass = css({
  styleOrder: 2,
  boxSizing: 'border-box',
  color: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
  fontSize: '14px',
  selectors: {
    '&[data-disabled]': {
      color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
    },
  },
})

// The field around it has what an Input has by itself
const stepperFieldClass = css({
  styleOrder: 2,
  // Firefox shows arrows of its own otherwise
  appearance: 'textfield',
  bg: 'transparent',
  border: 'none',
  boxShadow: 'none',
  py: '0',
  selectors: {
    '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
      display: 'none',
    },
  },
})
// What is wrong with it goes under all of the field
const stepperPartsClass = css({ styleOrder: 2, display: 'contents' })
const stepperErrorClass = css({ styleOrder: 2, order: 1 })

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

const digitsStyle = (digits: number) =>
  ({ '--stepperDigits': digits }) as React.CSSProperties

/** The ref is the `<input>`, or the `<output>` of a `type="text"` stepper */
const StepperInput = forwardRef<HTMLElement, StepperInputProps>(
  function StepperInput(
    { className, classNames, onChange, onBlur, onKeyDown, disabled, ...props },
    ref,
  ) {
    const stepper = useStepper()
    const { value, type, min, max } = stepper
    // As long as the longest number it can get to, where there is an end to it
    const digits = Math.max(
      ...[value, min, max]
        .filter(Number.isFinite)
        .map((number) => String(number).length),
    )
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
          className={clsx(stepperValueClass, stepperTextClass, className)}
          data-disabled={stepper.disabled || disabled || undefined}
          data-value={value}
          {...outputProps(props)}
          style={{ ...digitsStyle(digits), ...props.style }}
        >
          {Number(value).toString()}
        </output>
      )

    return (
      <Input
        aria-label="Stepper value"
        className={clsx(stepperValueClass, stepperFieldClass, className)}
        classNames={{
          ...classNames,
          container: clsx(stepperPartsClass, classNames?.container),
          errorMessage: clsx(stepperErrorClass, classNames?.errorMessage),
        }}
        data-value={value}
        disabled={stepper.disabled || disabled}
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
        style={{ ...digitsStyle(digits), ...props.style }}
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
