'use client'

import { Box, Button } from '@devup-ui/react'
import {
  type ComponentPropsWithoutRef,
  forwardRef,
  type ReactNode,
} from 'react'

import { clsx } from '../../utils/clsx'
import { pageFont } from '../../utils/pageFont'

interface HeadButtonProps extends ComponentPropsWithoutRef<'button'> {
  icon: ReactNode
  /** Whether the rows are as they are by it */
  on: boolean
}

/** The name of a column with what is done by it. Its text begins where that of the cells does */
export const HeadButton = forwardRef<HTMLButtonElement, HeadButtonProps>(
  function HeadButton({ children, className, icon, on, ...props }, ref) {
    return (
      <Button
        ref={ref}
        _before={{
          // Easier to press for a finger
          content: '""',
          inset: '-2px 0',
          pos: 'absolute',
        }}
        _focusVisible={{
          boxShadow:
            'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          // Shadows are not drawn in forced colors, where this one is
          outline: '2px solid transparent',
        }}
        _media={{
          // A touch leaves hover behind
          '(hover: hover)': {
            _hover: {
              bg: 'var(--tableHeadHover, var(--segmentHover, light-dark(#E6E6E9, #1B1B21)))',
            },
          },
          '(pointer: coarse)': { _before: { inset: '-8px 0' } },
        }}
        alignItems="center"
        bg="transparent"
        border="none"
        borderRadius="4px"
        boxSizing="border-box"
        className={clsx(pageFont, className)}
        color={
          on
            ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
            : 'var(--caption, light-dark(#595963, #D4D4D9))'
        }
        cursor="pointer"
        display="flex"
        fontSize="inherit"
        fontWeight="inherit"
        gap="4px"
        h="28px"
        letterSpacing="inherit"
        lineHeight="inherit"
        minW="0"
        pos="relative"
        px="8px"
        py="0"
        selectors={{
          '&[aria-expanded=true]': {
            bg: 'var(--tableHeadHover, var(--segmentHover, light-dark(#E6E6E9, #1B1B21)))',
            color: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
          },
        }}
        styleOrder={1}
        type="button"
        {...props}
      >
        {children !== undefined && (
          <Box
            as="span"
            overflow="hidden"
            styleOrder={1}
            textOverflow="ellipsis"
            whiteSpace="nowrap"
          >
            {children}
          </Box>
        )}
        <Box
          as="span"
          color={
            on
              ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #9E95FF)))'
              : 'var(--inputIcon, light-dark(#75757F, #93939B))'
          }
          display="flex"
          flexShrink="0"
          styleOrder={1}
        >
          {icon}
        </Box>
      </Button>
    )
  },
)
