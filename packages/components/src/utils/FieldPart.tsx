import { Input } from '@devup-ui/react'
import { clsx } from 'clsx'
import type { ComponentProps } from 'react'

import { iosText } from './iosText'
import { pageFont } from './pageFont'

interface FieldPartProps extends Omit<
  ComponentProps<'input'>,
  'className' | 'placeholder' | 'ref' | 'type'
> {
  /** Tells what goes in it, and how wide it is */
  placeholder: 'YYYY' | 'MM' | 'DD' | 'HH' | 'SS'
  invalid: boolean
}

/** One of the numbers a date or a time is typed as */
export function FieldPart({
  placeholder,
  disabled,
  invalid,
  ...props
}: FieldPartProps) {
  return (
    <Input
      _focus={{
        bg: 'var(--primary20, light-dark(#614FC433, #7D6DD833))',
      }}
      _placeholder={{
        color: disabled
          ? 'inherit'
          : 'var(--inputPlaceholder, light-dark(#A9A8AB, #CBCBCB))',
        fontSize: ['14px', null, null, null, '15px'],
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
      h="22px"
      inputMode="numeric"
      letterSpacing="inherit"
      lineHeight="1.2"
      onFocus={(event) => event.target.select()}
      outline="none"
      p="0"
      placeholder={placeholder}
      styleOrder={1}
      textAlign="center"
      type="text"
      w={
        { YYYY: '41px', MM: '28px', DD: '24px', HH: '26px', SS: '24px' }[
          placeholder
        ]
      }
      {...props}
    />
  )
}
