import { Box } from '@devup-ui/react'
import type { ComponentProps, ElementType } from 'react'

interface TextLinkProps extends ComponentProps<'a'> {
  as?: ElementType
  /**
   * What takes a press: 32px around a text with room over and under it (`tall`), 24px around one with
   * another right under it (`line`), or, where the footer is narrow, a whole `row` of 40px
   */
  press?: 'tall' | 'line' | 'row'
}

/** A link in the look of the text around it, with a line under it where a mouse is on it */
export function TextLink({
  as = 'a',
  press = 'tall',
  ...props
}: TextLinkProps) {
  return (
    <Box
      _container={{
        '(min-width: 1280px)': press === 'row' && {
          display: 'inline-block',
          my: '-6px',
          py: '6px',
        },
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, #7B6CFE)',
        outlineOffset: press === 'row' ? '-2px' : '1px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: { textDecoration: 'underline 1px currentColor' },
        },
      }}
      as={as}
      borderRadius="4px"
      color="inherit"
      display={press === 'row' ? 'block' : 'inline-block'}
      // The room for a press takes none from the text around it
      my={{ line: '-2px', row: '0', tall: '-6px' }[press]}
      py={{ line: '2px', row: '10px', tall: '6px' }[press]}
      styleOrder={1}
      textDecoration="none"
      textUnderlineOffset="4px"
      {...props}
    />
  )
}
