import { Box, Input, Text } from '@devup-ui/react'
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
      alignItems={isButton ? undefined : 'center'}
      aria-disabled={disabled}
      as="label"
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
              '1px solid var(--border, var(--primary, light-dark(#674DC7, #8163E1)))',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:disabled,:checked)': {
                  border:
                    '1px solid var(--hoverBorder, var(--primary, light-dark(#674DC7, #8163E1)))',
                  bg: 'var(--hoverBg, light-dark(color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, white 90%), color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, black 90%)))',
                },
              },
            },
          }}
          appearance="none"
          bg="var(--bg, var(--inputBg, light-dark(#fff, #2E2E2E)))"
          border="1px solid"
          borderColor="$border"
          borderRadius="100%"
          checked={checked}
          className={className}
          data-radio-input
          disabled={disabled}
          height="18px"
          m={0}
          selectors={{
            // checked
            '&:checked:not(:disabled)': {
              bg: 'var(--checkedBg, var(--primary, light-dark(#674DC7, #8163E1)))',
              border: '3px solid',
              borderColor:
                'var(--bg, var(--inputBg, light-dark(#fff, #2E2E2E)))',
              boxShadow:
                '0 0 0 1px var(--checkedBorder, var(--primary, light-dark(#674DC7, #8163E1)))',
            },
            // disabled
            '&:is(:disabled, [aria-disabled=true])': {
              bgColor: 'var(--disabledBg, light-dark(#F0F0F3, #47474A))',
            },
          }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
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
                  bg: `var(--hoverBg, light-dark(color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, white 90%), color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, black 90%)))`,
                  borderColor:
                    'var(--hoverBorder, var(--primary, light-dark(#674DC7, #8163E1)))',
                },
                '[data-radio-input]:not(:checked, :disabled) + &:hover': {
                  color:
                    'var(--hoverColor, var(--text, light-dark(#000, #fff)))',
                },
              },
            },
          }}
          alignItems="center"
          aria-disabled={disabled}
          bg="var(--bg, var(--inputBg, light-dark(#fff, #2E2E2E)))"
          border="1px solid"
          borderColor="$border"
          borderRadius={
            firstButton && lastButton
              ? '8px'
              : firstButton
                ? '8px 0 0 8px'
                : lastButton
                  ? '0 8px 8px 0'
                  : undefined
          }
          className={className}
          color="var(--text, light-dark(#000, #fff))"
          cursor="pointer"
          data-radio-button
          display="flex"
          justifyContent="center"
          px={8}
          py={3}
          selectors={{
            // checked
            '[data-radio-input]:checked + &:not([aria-disabled=true])': {
              fontWeight: 600,
              bg: `var(--checkedBg, light-dark(color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, white 80%), color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 10%, black 80%)))`,
              borderColor:
                'var(--checkedBorder, var(--primary, light-dark(#674DC7, #8163E1)))',
              color:
                'var(--checkedColor, var(--primary, light-dark(#674DC7, #8163E1)))',
            },
            // keyboard focus on the visually hidden radio
            '[data-radio-input]:focus-visible + &': {
              outline:
                '2px solid var(--checkedBorder, var(--primary, light-dark(#674DC7, #8163E1)))',
              outlineOffset: '-2px',
            },
            // disabled
            '[data-radio-input]:disabled + &': {
              cursor: 'not-allowed',
              bg: 'var(--disabledBg, light-dark(#F0F0F3, #47474A))',
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#D6D7DE, #373737)))',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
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
          transition="background-color 0.25s, border-color 0.25s"
          w="fit-content"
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
                    'var(--hoverColor, var(--text, light-dark(#000, #fff)))',
                },
              },
            },
          }}
          aria-disabled={disabled}
          className={classNames?.label}
          color="var(--text, light-dark(#000, #fff))"
          selectors={{
            '[data-radio-input]:checked:not(:disabled) + &': {
              color: 'var(--checkedColor, var(--text, light-dark(#000, #fff)))',
            },
            '&[aria-disabled=true]': {
              color:
                'var(--disabledColor, var(--inputDisabledText, light-dark(#D6D7DE, #373737)))',
            },
          }}
          style={{ ...style, ...styles?.label }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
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
        >
          {children}
        </Text>
      )}
    </Box>
  )
})
