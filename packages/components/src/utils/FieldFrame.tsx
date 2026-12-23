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
      _focusWithin={{
        borderColor: invalid
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--primary, light-dark(#634AF8, #7B6CFE))',
        boxShadow: invalid
          ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
          : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primary, #634AF8) 20%, transparent), color-mix(in srgb, var(--primary, #766EFF) 40%, transparent)))',
      }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:focus-within)': !disabled &&
              !invalid && {
                borderColor: 'var(--borderBold, light-dark(#93939B, #75757F))',
              },
          },
        },
      }}
      _motionReduce={{ transition: 'none' }}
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
          : disabled
            ? 'var(--border, light-dark(#E6E6E9, #43434C))'
            : 'var(--border, light-dark(#D4D4D9, #595963))'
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
      gap="8px"
      h="40px"
      justifyContent={start === 'icon' ? 'flex-start' : 'space-between'}
      letterSpacing="-0.02em"
      onMouseDown={onMouseDown}
      pl={start === 'icon' ? '11px' : '9px'}
      pos="relative"
      pr="11px"
      styleOrder={1}
      transition="border-color 0.15s, box-shadow 0.15s"
    >
      {children}
    </Box>
  )
}
