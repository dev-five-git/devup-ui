import { Box } from '@devup-ui/react'
import type { ComponentProps, ElementType } from 'react'

interface TextLinkProps extends ComponentProps<'a'> {
  as?: ElementType
  /**
   * What takes a press: the `text` alone, a `tall` part around it, or a whole `row` where the footer
   * is narrow
   */
  press?: 'text' | 'tall' | 'row'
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
          px: '0',
          py: '7px',
        },
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: press === 'row' ? '-2px' : '1px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: { textDecoration: 'underline 1px #FFFFFF' },
        },
      }}
      as={as}
      borderRadius="2px"
      color="inherit"
      display={
        press === 'text'
          ? 'inline'
          : press === 'tall'
            ? 'inline-block'
            : 'block'
      }
      px={press === 'row' ? '30px' : '0'}
      py={press === 'text' ? '0' : press === 'tall' ? '7px' : '14px'}
      styleOrder={1}
      textDecoration="none"
      textUnderlineOffset="4px"
      {...props}
    />
  )
}
