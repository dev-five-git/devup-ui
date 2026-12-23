'use client'

import { Box, Button, css, getTheme, setTheme } from '@devup-ui/react'
import { type ComponentProps, forwardRef } from 'react'

import { IconMoon } from './IconMoon'
import { IconSun } from './IconSun'

export interface ThemeButtonProps extends Omit<
  ComponentProps<'button'>,
  'children' | 'type'
> {
  /** The icon is 16px, 24px or 32px; the button takes presses in 32px at least */
  size?: 'sm' | 'md' | 'lg'
  /** What a press does, for screen readers: goes to the `dark` theme, or to the `light` one */
  labels?: {
    dark?: string
    light?: string
  }
  colors?: {
    text?: string
    primaryFocus?: string
  }
}

/**
 * Switches between the light and the dark theme, and shows the one the page is in: a sun or a moon.
 * The theme on the page picks the icon and the name in CSS alone, so both are right before any script
 * runs, and follow a theme that is set elsewhere.
 */
export const ThemeButton = forwardRef<HTMLButtonElement, ThemeButtonProps>(
  function ThemeButton(
    { size = 'md', labels, colors, onClick, ...props },
    ref,
  ) {
    return (
      <Button
        ref={ref}
        _before={{
          content: '""',
          inset: { sm: '-8px', md: '-4px', lg: '0' }[size],
          pos: 'absolute',
        }}
        _focusVisible={{
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          outlineOffset: '2px',
        }}
        // A touch leaves hover behind, and the icon would look disabled
        _media={{ '(hover: hover)': { _hover: { opacity: 0.6 } } }}
        bg="transparent"
        border="none"
        borderRadius="4px"
        boxSize={{ sm: '16px', md: '24px', lg: '32px' }[size]}
        color="var(--text, light-dark(#1B1B21, #FAFAFB))"
        cursor="pointer"
        display="inline-grid"
        flexShrink="0"
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          setTheme(getTheme() === 'dark' ? 'light' : 'dark')
        }}
        p="0"
        pos="relative"
        styleOrder={1}
        styleVars={{
          text: colors?.text,
          primaryFocus: colors?.primaryFocus,
        }}
        type="button"
        {...props}
      >
        {/* An icon shrinks for 120ms, and the other one waits for that before it grows */}
        <IconSun
          className={css({
            _motionReduce: { transition: 'none' },
            _themeDark: {
              _motionReduce: { transition: 'none' },
              transform: 'scale(0)',
              transition: 'transform 120ms ease-in',
            },
            boxSize: '100%',
            gridArea: '1 / 1',
            transform: 'scale(1)',
            transition: 'transform 160ms ease-out 120ms',
          })}
        />
        <IconMoon
          className={css({
            _motionReduce: { transition: 'none' },
            _themeDark: {
              _motionReduce: { transition: 'none' },
              transform: 'scale(1)',
              transition: 'transform 160ms ease-out 120ms',
            },
            boxSize: '100%',
            gridArea: '1 / 1',
            transform: 'scale(0)',
            transition: 'transform 120ms ease-in',
          })}
        />
        <Box
          _themeDark={{ display: 'none' }}
          as="span"
          clipPath="inset(50%)"
          display="block"
          h="1px"
          overflow="hidden"
          pos="absolute"
          w="1px"
          whiteSpace="nowrap"
        >
          {labels?.dark ?? 'Switch to dark mode'}
        </Box>
        <Box
          _themeDark={{ display: 'block' }}
          as="span"
          clipPath="inset(50%)"
          display="none"
          h="1px"
          overflow="hidden"
          pos="absolute"
          w="1px"
          whiteSpace="nowrap"
        >
          {labels?.light ?? 'Switch to light mode'}
        </Box>
      </Button>
    )
  },
)
