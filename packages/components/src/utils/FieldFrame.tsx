import { Box } from '@devup-ui/react'
import type { MouseEventHandler, ReactNode, Ref } from 'react'

interface FieldFrameProps {
  frameRef?: Ref<HTMLDivElement>
  /** What it begins with: text has room of its own around it */
  start: 'text' | 'icon'
  disabled: boolean
  invalid: boolean
  className?: string
  onMouseDown?: MouseEventHandler<HTMLDivElement>
  children: ReactNode
}

/** The line around the parts of a field, which looks as an `Input` does */
export function FieldFrame({
  frameRef,
  start,
  disabled,
  invalid,
  className,
  onMouseDown,
  children,
}: FieldFrameProps) {
  return (
    <Box
      ref={frameRef}
      _focusWithin={
        !invalid && {
          borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
        }
      }
      _media={{
        '(hover: hover)': {
          _hover: !disabled &&
            !invalid && {
              borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
            },
        },
      }}
      alignItems="center"
      bg={
        disabled
          ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
          : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
      }
      border="1px solid"
      borderColor={
        invalid
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius="8px"
      className={className}
      color={
        disabled
          ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor={disabled ? 'not-allowed' : 'text'}
      display="flex"
      fontSize="14px"
      gap="10px"
      h="40px"
      justifyContent={start === 'icon' ? 'flex-start' : 'space-between'}
      letterSpacing="-0.02em"
      onMouseDown={onMouseDown}
      pl={start === 'icon' ? '11px' : '9px'}
      pos="relative"
      pr="11px"
      styleOrder={1}
    >
      {children}
    </Box>
  )
}
