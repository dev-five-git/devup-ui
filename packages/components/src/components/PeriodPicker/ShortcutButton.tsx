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
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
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
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      fontSize={['13px', null, null, null, '14px']}
      fontWeight="600"
      h="32px"
      letterSpacing="-0.02em"
      lineHeight="1.2"
      onClick={onClick}
      px="10px"
      py="0"
      styleOrder={1}
      type="button"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}
