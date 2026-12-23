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
          borderColor: 'transparent',
          boxShadow: '0 0 0 1px var(--primary, light-dark(#674DC7, #8163E1))',
        }
      }
      _media={{
        '(hover: hover)': {
          _hover: !disabled &&
            !invalid && {
              borderColor: 'transparent',
              boxShadow:
                '0 0 0 1px var(--primary, light-dark(#674DC7, #8163E1))',
            },
        },
      }}
      alignItems="center"
      bg={
        disabled
          ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))'
          : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #2E2E2E)))'
      }
      border="1px solid"
      borderColor={
        invalid
          ? 'var(--error, light-dark(#D52B2E, #FF5B5E))'
          : 'var(--border, light-dark(#E4E4E4, #434343))'
      }
      borderRadius="6px"
      className={className}
      color={
        disabled
          ? 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))'
          : 'var(--text, light-dark(#272727, #F6F6F6))'
      }
      cursor={disabled ? 'not-allowed' : 'text'}
      display="flex"
      fontSize={['14px', null, null, null, '15px']}
      gap="10px"
      h="50px"
      justifyContent={start === 'icon' ? 'flex-start' : 'space-between'}
      letterSpacing={['-0.02em', null, null, null, '-0.03em']}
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
