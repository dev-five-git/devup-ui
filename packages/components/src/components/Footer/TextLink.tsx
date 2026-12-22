import { Box } from '@devup-ui/react'
import type { ComponentProps, ElementType } from 'react'

interface TextLinkProps extends ComponentProps<'a'> {
  as?: ElementType
  /**
   * What takes a press: a `tall` part around the text, or, where the footer is narrow, that part of a
   * text that is among others (`touch`) or a whole `row`
   */
  press?: 'tall' | 'touch' | 'row'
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
        '(min-width: 1280px)': press !== 'tall' && {
          display: press === 'row' ? 'inline-block' : 'inline',
          px: '0',
          py: press === 'row' ? '7px' : '0',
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
      display={press === 'row' ? 'block' : 'inline-block'}
      px={press === 'row' ? '30px' : '0'}
      py={press === 'row' ? '14px' : '7px'}
      styleOrder={1}
      textDecoration="none"
      textUnderlineOffset="4px"
      {...props}
    />
  )
}
