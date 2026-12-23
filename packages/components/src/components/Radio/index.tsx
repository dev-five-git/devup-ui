import { Box, css, Input, Text } from '@devup-ui/react'
import { forwardRef } from 'react'

import { holdBoldWidth } from '../../utils/holdBoldWidth'

type RadioProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  checked?: boolean
  classNames?: {
    label?: string
  }
  color?: string
  hoverColor?: string
  styles?: {
    label?: React.CSSProperties
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    border?: string
    text?: string
    bg?: string
    hoverBg?: string
    hoverBorder?: string
    hoverColor?: string
    checkedBg?: string
    checkedBorder?: string
    checkedColor?: string
    disabledBg?: string
    disabledColor?: string
  }
  variant?: 'default' | 'button'
} & (
    | {
        variant?: 'default'
        firstButton?: undefined
        lastButton?: undefined
      }
    | {
        variant: 'button'
        /** @deprecated Buttons of a group are no longer joined, so it does nothing */
        firstButton?: boolean
        /** @deprecated Buttons of a group are no longer joined, so it does nothing */
        lastButton?: boolean
      }
  )

// Easier to press than a line of text is. In the layer of what a group has for it
const pressArea = css({
  isolation: 'isolate',
  pos: 'relative',
  styleOrder: 1,
  _before: {
    content: '""',
    inset: '-2px 0',
    pos: 'absolute',
    // Under a link in the text
    zIndex: -1,
  },
})

export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  {
    className,
    disabled,
    children,
    variant = 'default',
    checked,
    classNames,
    styles,
    style,
    firstButton: _firstButton,
    lastButton: _lastButton,
    colors,
    color,
    hoverColor,
    ...props
  },
  ref,
) {
  const isButton = variant === 'button'
  return (
    <Box
      // Beside the first line of a longer text
      alignItems={isButton ? undefined : 'flex-start'}
      aria-disabled={disabled}
      as="label"
      className={isButton ? undefined : pressArea}
      cursor={isButton ? undefined : 'pointer'}
      display={isButton ? undefined : 'inline-flex'}
      gap={isButton ? undefined : '8px'}
      selectors={{
        '&[aria-disabled=true]': {
          cursor: 'default',
        },
      }}
      styleVars={{
        primary: colors?.primary,
        radioBorder: colors?.border,
        text: colors?.text ?? color,
        radioText: colors?.text ?? color,
        bg: colors?.bg,
        hoverBg: colors?.hoverBg,
        hoverBorder: colors?.hoverBorder,
        hoverColor: colors?.hoverColor ?? hoverColor,
        checkedBg: colors?.checkedBg,
        checkedBorder: colors?.checkedBorder,
        checkedColor: colors?.checkedColor,
        disabledBg: colors?.disabledBg,
        disabledColor: colors?.disabledColor,
        // Those of the theme belong to its own `primary`
        primaryFocus: colors?.primary && 'initial',
        primaryHover: colors?.primary && 'initial',
      }}
    >
      {isButton ? (
        <Input
          ref={ref}
          checked={checked}
          className={className}
          clipPath="inset(50%)"
          data-radio-input
          disabled={disabled}
          h="1px"
          m={0}
          opacity={0}
          overflow="hidden"
          pos="absolute"
          styleOrder={1}
          type="radio"
          w="1px"
          {...props}
        />
      ) : (
        <Input
          ref={ref}
          _focusVisible={{ outlineWidth: '2px' }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:disabled, :checked, :focus-visible)': {
                  bg: 'var(--hoverBg, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
                  boxShadow:
                    'inset 0 0 0 1.5px var(--hoverBorder, var(--inputIcon, light-dark(#75757F, #93939B)))',
                },
                '&:checked:hover:not(:disabled)': {
                  bgColor:
                    'var(--checkedBg, var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))))',
                },
              },
            },
          }}
          appearance="none"
          bg="var(--bg, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="none"
          borderRadius="100%"
          // Not a border, which browsers draw 1px thick where it is 1.5px
          boxShadow="inset 0 0 0 1.5px var(--radioBorder, var(--borderBold, light-dark(#93939B, #75757F)))"
          boxSizing="border-box"
          checked={checked}
          className={className}
          data-radio-input
          disabled={disabled}
          flexShrink="0"
          height="20px"
          m={0}
          // Shadows are not drawn in forced colors, where this is the circle
          outline="1px solid transparent"
          outlineOffset="-1px"
          selectors={{
            '&:focus-visible:not(:checked)': {
              boxShadow:
                'inset 0 0 0 1.5px var(--primary, light-dark(#634AF8, #7B6CFE)), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primary, #634AF8) 20%, transparent), color-mix(in srgb, var(--primary, #766EFF) 40%, transparent)))',
            },
            // One that is filled hides a ring next to it
            '&:checked:focus-visible': {
              boxShadow: 'none',
              outline:
                '2px solid var(--primaryFocus, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              outlineOffset: '2px',
            },
            // A dot of 8px, which the color around it does not reach
            '&:checked': {
              backgroundImage:
                'radial-gradient(circle, #FFF 3.75px, transparent 4.25px)',
            },
            '&:checked:not(:disabled)': {
              bgColor: 'var(--checkedBg, var(--primary, #634AF8))',
            },
            // A line of its own only where it is given one
            '&:checked:not(:disabled, :focus-visible)': {
              boxShadow: 'inset 0 0 0 1.5px var(--checkedBorder, transparent)',
            },
            '&:is(:disabled, [aria-disabled=true])': {
              bgColor:
                'var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
              boxShadow:
                'inset 0 0 0 1.5px var(--border, light-dark(#E6E6E9, #43434C))',
            },
            '&:checked:disabled': {
              bgColor: 'var(--toggleBg, light-dark(#93939B, #595963))',
              boxShadow: 'none',
            },
          }}
          styleOrder={1}
          transition="background-color 0.25s, box-shadow 0.25s"
          type="radio"
          width="20px"
          {...props}
        />
      )}
      {isButton ? (
        <Box
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '[data-radio-input]:not(:checked, :disabled) + &:hover': {
                  bg: 'var(--hoverBg, var(--containerPush, light-dark(#E6E6E9, #595963)))',
                  borderColor: 'var(--hoverBorder, transparent)',
                  color:
                    'var(--hoverColor, var(--radioText, var(--caption, light-dark(#595963, #D4D4D9))))',
                },
              },
            },
          }}
          alignItems="center"
          aria-disabled={disabled}
          border="1px solid transparent"
          borderRadius="8px"
          boxSizing="border-box"
          className={className}
          color="var(--radioText, var(--caption, light-dark(#595963, #D4D4D9)))"
          cursor="pointer"
          data-radio-button
          display="flex"
          fontSize="14px"
          justifyContent="center"
          letterSpacing="-0.02em"
          lineHeight="20px"
          minH="32px"
          overflowWrap="anywhere"
          pos="relative"
          px="11px"
          py="5px"
          selectors={{
            '[data-radio-input]:checked + &': {
              bg: 'var(--checkedBg, var(--containerBackground, light-dark(#FFFFFF, #2A2A32)))',
              borderColor:
                'var(--checkedBorder, var(--border, light-dark(#E6E6E9, #43434C)))',
              boxShadow: '0 1px 2px light-dark(#1010151F, #00000080)',
              color:
                'var(--checkedColor, var(--radioText, var(--text, light-dark(#1B1B21, #FAFAFB))))',
              fontWeight: 600,
            },
            // keyboard focus on the visually hidden radio
            '[data-radio-input]:focus-visible + &': {
              borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
              boxShadow:
                '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primary, #634AF8) 20%, transparent), color-mix(in srgb, var(--primary, #766EFF) 40%, transparent)))',
              outline: '2px solid transparent',
              zIndex: 1,
            },
            '[data-radio-input]:disabled + &': {
              bg: 'var(--disabledBg)',
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#93939B, #595963)))',
              cursor: 'not-allowed',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          textAlign="center"
          transition="background-color 0.25s, border-color 0.25s, box-shadow 0.25s"
          w="100%"
          wordBreak="keep-all"
        >
          {holdBoldWidth(children)}
        </Box>
      ) : (
        <Text
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '[data-radio-input]:hover:not(:checked, :disabled) + &': {
                  color:
                    'var(--hoverColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
                },
              },
            },
          }}
          aria-disabled={disabled}
          className={classNames?.label}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          fontSize="14px"
          letterSpacing="-0.02em"
          lineHeight="20px"
          // The middle of its first line is that of the radio, 20px tall
          mt="calc((20px - 1lh) / 2)"
          // Lines end between words, and within one that is too long for a line
          overflowWrap="anywhere"
          selectors={{
            '[data-radio-input]:checked:not(:disabled) + &': {
              color:
                'var(--checkedColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
            },
            '&[aria-disabled=true]': {
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#93939B, #595963)))',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          wordBreak="keep-all"
        >
          {children}
        </Text>
      )}
    </Box>
  )
})
