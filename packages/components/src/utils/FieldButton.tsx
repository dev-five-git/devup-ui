import { Box } from '@devup-ui/react'
import type { ReactNode, Ref } from 'react'

import { pageFont } from './pageFont'

interface FieldButtonProps {
  buttonRef: Ref<HTMLButtonElement>
  /** Whether the sheet is open */
  open: boolean
  /** Whether what it says is a hint, not a value */
  empty: boolean
  disabled: boolean
  describedBy?: string
  onClick: () => void
  children: ReactNode
}

/** All of a `FieldFrame` where there is no mouse, to open a sheet in place of parts to type in */
export function FieldButton({
  buttonRef,
  open,
  empty,
  disabled,
  describedBy,
  onClick,
  children,
}: FieldButtonProps) {
  return (
    <Box
      ref={buttonRef}
      // Of all of the frame
      _before={{ content: '""', inset: '0', pos: 'absolute' }}
      _media={{ '(hover: hover) and (pointer: fine)': { display: 'none' } }}
      aria-describedby={describedBy}
      aria-expanded={open}
      aria-haspopup="dialog"
      as="button"
      bg="transparent"
      border="none"
      className={pageFont}
      color={
        disabled || !empty
          ? 'inherit'
          : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
      }
      cursor={disabled ? 'not-allowed' : 'pointer'}
      disabled={disabled}
      display="block"
      flex="1"
      fontSize={empty ? ['13px', null, null, null, '14px'] : 'inherit'}
      letterSpacing={empty ? '-0.02em' : 'inherit'}
      lineHeight="1.2"
      minW="0"
      onClick={onClick}
      outline="none"
      overflow="hidden"
      p="0"
      styleOrder={1}
      textAlign="left"
      textOverflow="ellipsis"
      type="button"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}
