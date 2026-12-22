'use client'

import { Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  type ForwardedRef,
  forwardRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useState,
} from 'react'

import { Checkbox } from '../Checkbox'

type CheckboxValue = string | number

export interface CheckboxGroupProps<T extends CheckboxValue> {
  options: {
    value: T
    label: ReactNode
    disabled?: boolean
  }[]
  /** Those that are checked */
  value?: T[]
  defaultValue?: T[]
  onChange?: (value: T[]) => void
  disabled?: boolean
  /** In a row from 768px and in a column below without it */
  direction?: 'row' | 'column'
  /** The name of all of them in a form */
  name?: string
  /** The accessible name of the group */
  label?: string
  /** The id of what names the group on the page */
  'aria-labelledby'?: string
  className?: string
  colors?: ComponentProps<typeof Checkbox>['colors']
}

function CheckboxGroupWithRef<T extends CheckboxValue>(
  {
    options,
    value: valueProp,
    defaultValue = [],
    onChange,
    disabled = false,
    direction,
    name,
    label,
    'aria-labelledby': labelledBy,
    className,
    colors,
  }: CheckboxGroupProps<T>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const id = useId()
  const [innerValue, setInnerValue] = useState(defaultValue)
  const value = valueProp ?? innerValue

  return (
    <Flex
      ref={ref}
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-labelledby={labelledBy}
      className={className}
      flexDirection={
        direction
          ? { row: 'row', column: 'column' }[direction]
          : ['column', null, 'row']
      }
      flexWrap="wrap"
      gap="16px 30px"
      role="group"
      selectors={{
        // Easier to press than a line of text is, over the box as well and short of the options next to it
        '& > * > label + label': { isolation: 'isolate', pos: 'relative' },
        '& > * > label + label::before': {
          content: '""',
          inset: '-7.6px 0 -7.6px -18px',
          pos: 'absolute',
          // Under a link in the text
          zIndex: -1,
        },
      }}
      styleOrder={1}
    >
      {options.map((option) => (
        <Checkbox
          key={option.value}
          checked={value.includes(option.value)}
          colors={colors}
          disabled={disabled || option.disabled}
          id={`${id}-${option.value}`}
          name={name}
          onChange={(checked) => {
            // In the order of the options, however they were checked
            const next = options
              .map((each) => each.value)
              .filter((each) =>
                each === option.value ? checked : value.includes(each),
              )
            setInnerValue(next)
            onChange?.(next)
          }}
          value={option.value}
        >
          {option.label}
        </Checkbox>
      ))}
    </Flex>
  )
}

// forwardRef drops the type parameter, so the generic signature is restored
export const CheckboxGroup = forwardRef(CheckboxGroupWithRef) as <
  T extends CheckboxValue,
>(
  props: CheckboxGroupProps<T> & { ref?: Ref<HTMLDivElement> },
) => ReactElement
