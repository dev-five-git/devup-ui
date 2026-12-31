import { Input } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { clsx } from './clsx'
import { iosText } from './iosText'
import { pageFont } from './pageFont'

interface FieldPartProps extends Omit<
  ComponentProps<'input'>,
  'className' | 'placeholder' | 'ref' | 'type'
> {
  /** Tells what goes in it */
  placeholder: 'YYYY' | 'MM' | 'DD' | 'HH' | 'SS'
  invalid: boolean
  value: string
}

/** One of the numbers a date or a time is typed as */
export function FieldPart({
  placeholder,
  disabled,
  invalid,
  value,
  ...props
}: FieldPartProps) {
  return (
    <Input
      _focus={{
        bg: 'var(--primary20, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
      }}
      _placeholder={{
        color: disabled
          ? 'inherit'
          : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
        fontSize: '14px',
        letterSpacing: '-0.02em',
        opacity: 1,
      }}
      // All of a part is selected as it gets focus, which its background tells
      _selection={{ bg: 'transparent' }}
      aria-invalid={invalid || undefined}
      autoComplete="off"
      bg="transparent"
      border="none"
      borderRadius="4px"
      boxSizing="border-box"
      className={clsx(pageFont, iosText)}
      color="inherit"
      disabled={disabled}
      fontSize="inherit"
      // 11 is as wide as 28, so that the parts are as far apart
      fontVariantNumeric="tabular-nums"
      h="20px"
      inputMode="numeric"
      letterSpacing="inherit"
      lineHeight="20px"
      onFocus={(event) => event.target.select()}
      outline="none"
      p="0"
      placeholder={placeholder}
      selectors={{ '&:lang(ja)::placeholder': { letterSpacing: '0' } }}
      styleOrder={1}
      textAlign="center"
      type="text"
      value={value}
      // As wide as what is in it and 2px on both sides, so that what is between two parts is as far from both
      w={
        value
          ? placeholder === 'YYYY'
            ? 'calc(2.4em + 4px)'
            : 'calc(1.2em + 4px)'
          : {
              YYYY: 'calc(2.46em + 4px)',
              MM: 'calc(1.66em + 4px)',
              DD: 'calc(1.33em + 4px)',
              HH: 'calc(1.37em + 4px)',
              SS: 'calc(1.18em + 4px)',
            }[placeholder]
      }
      {...props}
    />
  )
}
