import { Box } from '@devup-ui/react'

import { pageFont } from '../../utils/pageFont'

interface ShortcutButtonProps {
  /** Whether it is in the main color */
  main?: boolean
  onClick: () => void
  children: string
}

/** A text under a calendar that empties it, or turns it to today */
export function ShortcutButton({
  main,
  onClick,
  children,
}: ShortcutButtonProps) {
  return (
    <Box
      _focusVisible={{
        boxShadow:
          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
          },
        },
      }}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      className={pageFont}
      color={
        main
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'var(--caption, light-dark(#595963, #D4D4D9))'
      }
      cursor="pointer"
      fontSize="14px"
      fontWeight="600"
      h="40px"
      letterSpacing="-0.02em"
      lineHeight="20px"
      onClick={onClick}
      px="8px"
      py="0"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      type="button"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}
