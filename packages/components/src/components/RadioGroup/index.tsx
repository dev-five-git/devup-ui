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
      className={classNames?.container}
      display={variant === 'button' ? 'grid' : 'flex'}
      flexDirection={
        direction
          ? { row: 'row', column: 'column' }[direction]
          : ['column', null, 'row']
      }
      flexWrap={variant === 'button' ? undefined : 'wrap'}
      gap={variant === 'button' ? 0 : '16px 30px'}
      // As wide as the widest of them, and at least 100px where there is room
      gridAutoColumns={
        variant === 'button'
          ? ['minmax(0, 1fr)', null, 'minmax(100px, 1fr)']
          : undefined
      }
      gridAutoFlow={variant === 'button' ? 'column' : undefined}
      role="radiogroup"
      selectors={
        variant === 'button'
          ? undefined
          : {
              // Easier to press than a line of text is, and short of the options next to it
              '& > label': { isolation: 'isolate', pos: 'relative' },
              '& > label::before': {
                content: '""',
                inset: '-7px 0',
                pos: 'absolute',
                // Under a link in the text
                zIndex: -1,
              },
            }
      }
      style={styles?.container}
      styleOrder={1}
      w={variant === 'button' ? ['100%', null, 'fit-content'] : undefined}
    >
      {options.map((option, idx) => {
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
        return variant === 'button' ? (
          <Radio
            key={stringValue}
            colors={colors}
            firstButton={idx === 0}
            lastButton={idx === options.length - 1}
            variant={variant}
            {...props}
          >
            {label}
          </Radio>
        ) : (
          <Radio key={stringValue} colors={colors} variant={variant} {...props}>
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
