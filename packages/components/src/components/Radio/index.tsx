import { Box, css, Input, Text } from '@devup-ui/react'
import { forwardRef } from 'react'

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
    inset: '-3px 0',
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
    firstButton,
    lastButton,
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
      gap={isButton ? undefined : 2}
      selectors={{
        '&[aria-disabled=true]': {
          cursor: 'default',
        },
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
          _focusVisible={{
            outline:
              '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:disabled,:checked)': {
                  border:
                    '1px solid var(--hoverBorder, var(--primary, light-dark(#634AF8, #7B6CFE)))',
                  bg: 'var(--hoverBg, var(--primaryBg, light-dark(#F6F4FE, #766EFF38)))',
                },
              },
            },
          }}
          appearance="none"
          bg="var(--bg, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid"
          borderColor="var(--border, light-dark(#E6E6E9, #43434C))"
          borderRadius="100%"
          checked={checked}
          className={className}
          data-radio-input
          disabled={disabled}
          flexShrink="0"
          height="18px"
          m={0}
          selectors={{
            // checked
            '&:checked:not(:disabled)': {
              bg: 'var(--checkedBg, var(--primary, #634AF8))',
              borderColor:
                'var(--checkedBorder, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              // Room around a dot of 12px
              boxShadow:
                'inset 0 0 0 2px var(--bg, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))',
            },
            // disabled
            '&:is(:disabled, [aria-disabled=true])': {
              bg: 'var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
            },
            '&:checked:disabled': {
              bg: 'var(--caption, light-dark(#595963, #D4D4D9))',
              boxShadow:
                'inset 0 0 0 2px var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
            },
          }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
            primaryText: colors?.primaryText ?? colors?.primary,
            border: colors?.border,
            text: colors?.text ?? color,
            bg: colors?.bg,
            hoverBg: colors?.hoverBg,
            hoverBorder: colors?.hoverBorder,
            hoverColor: colors?.hoverColor ?? hoverColor,
            checkedBg: colors?.checkedBg,
            checkedBorder: colors?.checkedBorder,
            checkedColor: colors?.checkedColor,
            disabledBg: colors?.disabledBg,
            disabledColor: colors?.disabledColor,
          }}
          transition=".25s"
          type="radio"
          width="18px"
          {...props}
        />
      )}
      {variant === 'button' ? (
        <Box
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not([aria-disabled=true])': {
                  bg: 'var(--hoverBg, var(--primaryBg, light-dark(#F6F4FE, #766EFF38)))',
                  borderColor:
                    'var(--hoverBorder, var(--primary, light-dark(#634AF8, #7B6CFE)))',
                  zIndex: 1,
                },
                '[data-radio-input]:not(:checked, :disabled) + &:hover': {
                  color:
                    'var(--hoverColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
                },
              },
            },
          }}
          alignItems="center"
          aria-disabled={disabled}
          bg="var(--bg, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid"
          borderColor="var(--border, light-dark(#E6E6E9, #43434C))"
          borderRadius={
            firstButton && lastButton
              ? '6px'
              : firstButton
                ? '6px 0 0 6px'
                : lastButton
                  ? '0 6px 6px 0'
                  : undefined
          }
          boxSizing="border-box"
          className={className}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          cursor="pointer"
          data-radio-button
          display="flex"
          fontSize={['14px', null, null, null, '15px']}
          justifyContent="center"
          letterSpacing={['-0.02em', null, null, null, '-0.03em']}
          lineHeight="1.2"
          minH="50px"
          // One line between two of them, that of the one over the other
          ml={isButton && !firstButton ? '-1px' : 0}
          overflowWrap="anywhere"
          pos="relative"
          px="11px"
          py="9px"
          selectors={{
            // checked
            '[data-radio-input]:checked + &:not([aria-disabled=true])': {
              fontWeight: 700,
              letterSpacing: '-0.02em',
              zIndex: 1,
              bg: 'var(--checkedBg, var(--secondary, light-dark(#EEE9FF, #766EFF47)))',
              borderColor:
                'var(--checkedBorder, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              color:
                'var(--checkedColor, var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF))))',
            },
            // keyboard focus on the visually hidden radio
            '[data-radio-input]:focus-visible + &': {
              outline:
                '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
              zIndex: 2,
            },
            // disabled
            '[data-radio-input]:disabled + &': {
              cursor: 'not-allowed',
              bg: 'var(--disabledBg, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#93939B, #595963)))',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
            primaryText: colors?.primaryText ?? colors?.primary,
            border: colors?.border,
            text: colors?.text ?? color,
            bg: colors?.bg,
            hoverBg: colors?.hoverBg,
            hoverBorder: colors?.hoverBorder,
            hoverColor: colors?.hoverColor ?? hoverColor,
            checkedBg: colors?.checkedBg,
            checkedBorder: colors?.checkedBorder,
            checkedColor: colors?.checkedColor,
            disabledBg: colors?.disabledBg,
            disabledColor: colors?.disabledColor,
          }}
          textAlign="center"
          transition="background-color 0.25s, border-color 0.25s"
          w="100%"
          wordBreak="keep-all"
        >
          {children}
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
          fontSize={['14px', null, null, null, '15px']}
          letterSpacing={['-0.02em', null, null, null, '-0.03em']}
          lineHeight="1.2"
          // The middle of its first line is that of the radio, 18px tall
          mt="calc((18px - 1lh) / 2)"
          // Lines end between words, and within one that is too long for a line
          overflowWrap="anywhere"
          selectors={{
            '[data-radio-input]:checked:not(:disabled) + &': {
              color:
                'var(--checkedColor, var(--text, light-dark(#1B1B21, #FAFAFB)))',
            },
            '&[aria-disabled=true]': {
              color:
                'var(--disabledColor, var(--inputIcon, light-dark(#75757F, #93939B)))',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
            primaryText: colors?.primaryText ?? colors?.primary,
            border: colors?.border,
            text: colors?.text ?? color,
            bg: colors?.bg,
            hoverBg: colors?.hoverBg,
            hoverBorder: colors?.hoverBorder,
            hoverColor: colors?.hoverColor ?? hoverColor,
            checkedBg: colors?.checkedBg,
            checkedBorder: colors?.checkedBorder,
            checkedColor: colors?.checkedColor,
            disabledBg: colors?.disabledBg,
            disabledColor: colors?.disabledColor,
          }}
          wordBreak="keep-all"
        >
          {children}
        </Text>
      )}
    </Box>
  )
})
