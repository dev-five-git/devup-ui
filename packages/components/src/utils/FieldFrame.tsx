import { Box } from '@devup-ui/react'
import type { MouseEventHandler, ReactNode, Ref } from 'react'

interface FieldFrameProps {
  frameRef?: Ref<HTMLDivElement>
  /** Whether what it opens is there, which has focus in its place */
  open?: boolean
  disabled: boolean
  invalid: boolean
  className?: string
  onClick?: MouseEventHandler<HTMLDivElement>
  onMouseDown?: MouseEventHandler<HTMLDivElement>
  children: ReactNode
}

/** The line around the parts of a field, which looks as an `Input` does */
export function FieldFrame({
  frameRef,
  open = false,
  disabled,
  invalid,
  className,
  onClick,
  onMouseDown,
  children,
}: FieldFrameProps) {
  return (
    <Box
      ref={frameRef}
      _focusWithin={{
        borderColor: invalid
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
        boxShadow: invalid
          ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
          : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
      }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:focus-within)': !disabled &&
              !invalid &&
              !open && {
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
            : open
              ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))'
              : 'var(--border, light-dark(#D4D4D9, #595963))'
      }
      borderRadius="8px"
      boxShadow={
        open &&
        (invalid
          ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
          : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))')
      }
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
      justifyContent="space-between"
      letterSpacing="-0.02em"
      onClick={onClick}
      onMouseDown={onMouseDown}
      // The parts have 2px of their own around them
      pl="9px"
      pos="relative"
      pr="11px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      transition="border-color 0.15s, box-shadow 0.15s"
    >
      {children}
    </Box>
  )
}
