'use client'
import { Flex } from '@devup-ui/react'
import {
  type ForwardedRef,
  forwardRef,
  type ReactElement,
  type Ref,
  useId,
  useState,
} from 'react'

import { Radio } from '../Radio'

type RadioValue = string | number | boolean

export interface RadioGroupProps<T extends RadioValue> {
  options: {
    value: T
    label: React.ReactNode
    disabled?: boolean
  }[]
  disabled?: boolean
  /** In a row from 768px and in a column below without it. Buttons are always in a row */
  direction?: 'row' | 'column'
  variant?: 'default' | 'button'
  style?: React.CSSProperties
  value?: T
  onChange?: (value: T) => void
  defaultValue?: T
  /** The name the radios share, generated when not given */
  name?: string
  /** The accessible name of the group */
  label?: string
  /** The id of what names the group on the page */
  'aria-labelledby'?: string
  className?: string
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    border?: string
    text?: string
    bg?: string
    hoverBg?: string
    hoverBorder?: string
    hoverColor?: string
    checkedBg?: string
    checkedBorder?: string
    checkedColor?: string
    disabledBg?: string
    disabledColor?: string
  }
  classNames?: {
    label?: string
    container?: string
  }
  styles?: {
    label?: React.CSSProperties
    container?: React.CSSProperties
  }
}
function RadioGroupWithRef<T extends RadioValue>(
  {
    disabled,
    options,
    direction,
    variant = 'default',
    style,
    value,
    onChange,
    defaultValue,
    colors,
    className,
    classNames,
    styles,
    name,
    label,
    'aria-labelledby': labelledBy,
  }: RadioGroupProps<T>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const generatedId = useId()
  const [innerValue, setInnerValue] = useState<T | undefined>(defaultValue)
  const resultValue = value !== undefined ? value : innerValue

  function handleChange(next: T) {
    onChange?.(next)
    setInnerValue(next)
  }

  return (
    <Flex
      ref={ref}
      aria-disabled={disabled}
      aria-label={label}
      aria-labelledby={labelledBy}
      bg={
        variant === 'button' &&
        'var(--bg, var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21))))'
      }
      borderRadius={variant === 'button' && '8px'}
      boxSizing="border-box"
      className={classNames?.container}
      display={variant === 'button' ? 'grid' : 'flex'}
      flexDirection={
        direction
          ? { row: 'row', column: 'column' }[direction]
          : ['column', null, 'row']
      }
      flexWrap={variant === 'button' ? undefined : 'wrap'}
      gap={variant === 'button' ? 0 : '16px 24px'}
      // As wide as the widest of them, and at least 96px where there is room, of which 1px is that of the next one
      gridAutoColumns={
        variant === 'button'
          ? ['minmax(0, 1fr)', null, 'minmax(95px, 1fr)']
          : undefined
      }
      gridAutoFlow={variant === 'button' ? 'column' : undefined}
      pr={variant === 'button' && '1px'}
      role="radiogroup"
      selectors={
        variant === 'button'
          ? undefined
          : {
              // Taller to press than one alone, short of the options next to it
              '& > label::before': { inset: '-6px 0' },
            }
      }
      style={styles?.container}
      styleOrder={1}
      styleVars={{ bg: variant === 'button' ? colors?.bg : undefined }}
      w={variant === 'button' ? ['100%', null, 'fit-content'] : undefined}
    >
      {options.map((option, index) => {
        const { value: optionValue, label } = option
        const blocked = disabled || option.disabled
        const stringValue = String(optionValue)
        const props = {
          checked: resultValue === optionValue,
          disabled: blocked,
          name: name ?? generatedId,
          value: stringValue,
          onChange: () => !blocked && handleChange(optionValue),
          className,
          classNames,
          styles,
          style,
        } as const
        if (variant !== 'button') {
          return (
            <Radio key={stringValue} colors={colors} {...props}>
              {label}
            </Radio>
          )
        }
        return (
          <Radio
            key={stringValue}
            colors={colors}
            firstButton={index === 0}
            lastButton={index === options.length - 1}
            variant="button"
            {...props}
          >
            {label}
          </Radio>
        )
      })}
    </Flex>
  )
}
// forwardRef drops the type parameter, so the generic signature is restored
export const RadioGroup = forwardRef(RadioGroupWithRef) as <
  T extends RadioValue,
>(
  props: RadioGroupProps<T> & { ref?: Ref<HTMLDivElement> },
) => ReactElement
