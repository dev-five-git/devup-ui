'use client'

import { Box, Button, css, getTheme, setTheme } from '@devup-ui/react'
import { type ComponentProps, forwardRef } from 'react'

import {
  IconMoon,
  IconMoonFilled,
  IconSun,
  IconSunFilled,
} from '../../utils/icons'

export interface ThemeButtonProps extends Omit<
  ComponentProps<'button'>,
  'children' | 'type'
> {
  /** `filled` icons go beside those of brands, and `line` ones beside others */
  variant?: 'line' | 'filled'
  /** 32px with an icon of 16px, 40px with one of 20px or 48px with one of 24px */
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
    { variant = 'line', size = 'md', labels, colors, onClick, ...props },
    ref,
  ) {
    const [Sun, Moon] =
      variant === 'filled'
        ? [IconSunFilled, IconMoonFilled]
        : [IconSun, IconMoon]
    const iconSize = ({ sm: 16, md: 20, lg: 24 } as const)[size]
    return (
      <Button
        ref={ref}
        _focusVisible={{
          borderColor:
            'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
          boxShadow:
            '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          // Shadows are not drawn in forced colors, where this one is
          outline: '2px solid transparent',
        }}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            _hover: {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
          },
        }}
        bg="transparent"
        border="1px solid transparent"
        borderRadius="8px"
        boxSize={{ sm: '32px', md: '40px', lg: '48px' }[size]}
        boxSizing="border-box"
        color="var(--text, light-dark(#43434C, #E6E6E9))"
        cursor="pointer"
        display="inline-grid"
        flexShrink="0"
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          setTheme(getTheme() === 'dark' ? 'light' : 'dark')
        }}
        p="0"
        placeItems="center"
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
        <Sun
          className={css({
            _motionReduce: { transition: 'none' },
            _themeDark: {
              _motionReduce: { transition: 'none' },
              transform: 'scale(0)',
              transition: 'transform 120ms ease-in',
            },
            gridArea: '1 / 1',
            transform: 'scale(1)',
            transition: 'transform 160ms ease-out 120ms',
          })}
          size={iconSize}
        />
        <Moon
          className={css({
            _motionReduce: { transition: 'none' },
            _themeDark: {
              _motionReduce: { transition: 'none' },
              transform: 'scale(1)',
              transition: 'transform 160ms ease-out 120ms',
            },
            gridArea: '1 / 1',
            transform: 'scale(0)',
            transition: 'transform 120ms ease-in',
          })}
          size={iconSize}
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
