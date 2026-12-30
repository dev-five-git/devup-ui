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
        /** Whether it is at one of the ends of buttons that are joined, which are round */
        firstButton?: boolean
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
    firstButton = false,
    lastButton = false,
    colors,
    color,
    hoverColor,
    ...props
  },
  ref,
) {
  const isButton = variant === 'button'
  const ends = firstButton
    ? lastButton
      ? 'both'
      : 'first'
    : lastButton
      ? 'last'
      : 'none'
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
      // Two buttons share the line between them
      mr={isButton ? '-1px' : undefined}
      selectors={{
        '&[aria-disabled=true]': {
          cursor: 'default',
        },
      }}
      styleVars={{
        primary: colors?.primary,
        onPrimary: (colors?.primary ?? colors?.checkedBg) && 'initial',
        primaryLine: colors?.primary && 'initial',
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
        primaryText: colors?.primaryText ?? colors?.primary,
        secondary: colors?.primary && 'initial',
      }}
      userSelect="none"
      // A press that lasts selects text on iOS, and is then dropped
      WebkitUserSelect="none"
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
          // What one that is chosen is filled with, a dot of 8px and the color around it. It pops out of the middle
          _before={{
            backgroundImage:
              'radial-gradient(circle, var(--onPrimary, #FFF) 3.75px, transparent 4.25px)',
            bgColor: 'var(--checkedBg, var(--primary, #634AF8))',
            borderRadius: '100%',
            content: '""',
            inset: '0',
            pos: 'absolute',
            transform: 'scale(0)',
          }}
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
                '&:checked:hover:not(:disabled)::before': {
                  bgColor:
                    'var(--checkedBg, var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))))',
                },
              },
            },
          }}
          _motionReduce={{ transition: 'none' }}
          _motionSafe={{
            selectors: {
              '&::before': { transition: 'transform 0.15s ease-in' },
              // What is behind it goes once it is covered
              '&:checked': {
                transition: 'background-color 0s 0.3s, box-shadow 0.3s',
              },
              // Larger than it is for a moment
              '&:checked::before': {
                transition:
                  'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.25s',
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
          pos="relative"
          selectors={{
            // What a mouse is over, for a finger as well
            '&:active:not(:disabled, :checked, :focus-visible)': {
              bg: 'var(--hoverBg, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
              boxShadow:
                'inset 0 0 0 1.5px var(--hoverBorder, var(--inputIcon, light-dark(#75757F, #93939B)))',
            },
            '&:checked:active:not(:disabled)::before': {
              bgColor:
                'var(--checkedBg, var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))))',
            },
            '&:focus-visible:not(:checked)': {
              boxShadow:
                'inset 0 0 0 1.5px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
            },
            // One that is filled hides a ring next to it
            '&:checked:focus-visible': {
              outline:
                '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
              outlineOffset: '2px',
            },
            // Nothing of what is covered is seen at the edge
            '&:checked': {
              bgColor: 'transparent',
              boxShadow: 'inset 0 0 0 1.5px transparent',
            },
            '&:checked::before': { transform: 'none' },
            // A line of its own only where it is given one
            '&:checked:not(:disabled, :focus-visible)::before': {
              boxShadow: 'inset 0 0 0 1.5px var(--checkedBorder, transparent)',
            },
            '&:is(:disabled, [aria-disabled=true]):not(:checked)': {
              bgColor:
                'var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
              boxShadow:
                'inset 0 0 0 1.5px var(--border, light-dark(#E6E6E9, #43434C))',
            },
            '&:checked:disabled::before': {
              backgroundImage:
                'radial-gradient(circle, #FFF 3.75px, transparent 4.25px)',
              bgColor: 'var(--toggleBg, light-dark(#93939B, #595963))',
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
          // The ring around one that is chosen, 2px apart, of which the corners are round as well
          _after={{
            border: '2px solid transparent',
            borderRadius: {
              both: '12px',
              first: '12px 4px 4px 12px',
              last: '4px 12px 12px 4px',
              none: '4px',
            }[ends],
            content: '""',
            inset: '-5px',
            pointerEvents: 'none',
            pos: 'absolute',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '[data-radio-input]:not(:checked, :disabled) + &:hover': {
                  bg: 'var(--hoverBg, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
                  borderColor:
                    'var(--hoverBorder, var(--radioBorder, var(--border, light-dark(#D4D4D9, #595963))))',
                  color:
                    'var(--hoverColor, var(--radioText, var(--text, light-dark(#1B1B21, #FAFAFB))))',
                },
              },
            },
          }}
          _motionReduce={{ transition: 'none' }}
          alignItems="center"
          aria-disabled={disabled}
          border="1px solid"
          borderColor="var(--radioBorder, var(--border, light-dark(#D4D4D9, #595963)))"
          borderRadius={
            {
              both: '8px',
              first: '8px 0 0 8px',
              last: '0 8px 8px 0',
              none: '0',
            }[ends]
          }
          boxSizing="border-box"
          className={className}
          color="var(--radioText, var(--text, light-dark(#1B1B21, #FAFAFB)))"
          cursor="pointer"
          data-radio-button
          display="flex"
          fontSize="14px"
          justifyContent="center"
          letterSpacing="-0.02em"
          lineHeight="20px"
          minH="40px"
          overflowWrap="anywhere"
          pos="relative"
          px="15px"
          py="9px"
          selectors={{
            // What a mouse is over, for a finger as well
            '[data-radio-input]:not(:checked, :disabled) + &:active': {
              bg: 'var(--hoverBg, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
              borderColor:
                'var(--hoverBorder, var(--radioBorder, var(--border, light-dark(#D4D4D9, #595963))))',
              color:
                'var(--hoverColor, var(--radioText, var(--text, light-dark(#1B1B21, #FAFAFB))))',
            },
            // Over the ones beside it, for its line to be seen on both sides
            '[data-radio-input]:checked + &': {
              bg: 'var(--checkedBg, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
              borderColor:
                'var(--checkedBorder, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
              color:
                'var(--checkedColor, var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF))))',
              fontWeight: 600,
              zIndex: 1,
            },
            // keyboard focus on the visually hidden radio
            '[data-radio-input]:focus-visible + &': {
              outline: '2px solid transparent',
              zIndex: 2,
            },
            '[data-radio-input]:focus-visible:not(:checked) + &': {
              borderColor:
                'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              boxShadow:
                '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
            },
            '[data-radio-input]:checked:focus-visible + &::after': {
              borderColor:
                'var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
            },
            '[data-radio-input]:disabled + &': {
              bg: 'var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
              borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#93939B, #595963)))',
              cursor: 'not-allowed',
            },
            '[data-radio-input]:checked:disabled + &': {
              bg: 'var(--disabledBg, light-dark(#E6E6E9, #43434C))',
              color:
                'var(--disabledColor, var(--inputPlaceholder, light-dark(#75757F, #93939B)))',
            },
            '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          textAlign="center"
          transition="background-color 0.15s, border-color 0.15s, color 0.15s, box-shadow 0.15s"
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
            '[data-radio-input]:active:not(:checked, :disabled) + &': {
              color:
                'var(--hoverColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
            },
            '[data-radio-input]:checked:not(:disabled) + &': {
              color:
                'var(--checkedColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
            },
            '&[aria-disabled=true]': {
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#93939B, #595963)))',
            },
            '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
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
