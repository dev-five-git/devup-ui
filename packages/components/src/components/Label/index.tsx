import { Box, type DevupThemeTypography, Text } from '@devup-ui/react'
import { type ComponentProps, forwardRef } from 'react'

export interface LabelProps extends ComponentProps<'label'> {
  /** Marks the field as required with an asterisk; set `required` on the field itself too */
  required?: boolean
  /** Dims the label to match a disabled field */
  disabled?: boolean
  typography?: keyof DevupThemeTypography
  classNames?: {
    required?: string
  }
  colors?: {
    text?: string
    required?: string
    disabledText?: string
  }
}

/** A text label for a form field, linked to it with `htmlFor` or by wrapping it */
export const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  {
    required = false,
    disabled = false,
    typography,
    classNames,
    colors,
    children,
    ...props
  },
  ref,
) {
  return (
    <Box
      ref={ref}
      alignItems="center"
      as="label"
      color={
        disabled
          ? 'var(--disabledText, light-dark(#A9A8AB, #5E5E62))'
          : 'var(--text, light-dark(#272727, #F6F6F6))'
      }
      cursor={disabled ? 'default' : 'pointer'}
      data-disabled={disabled || undefined}
      display="inline-flex"
      fontSize="14px"
      fontWeight="500"
      gap="2px"
      letterSpacing="-0.02em"
      lineHeight="1.3"
      styleOrder={1}
      styleVars={{
        text: colors?.text,
        required: colors?.required,
        disabledText: colors?.disabledText,
      }}
      typography={typography}
      {...props}
    >
      {children}
      {required && (
        <Text
          aria-hidden
          as="span"
          className={classNames?.required}
          color="var(--required, light-dark(#D52B2E, #FF5B5E))"
          styleOrder={1}
        >
          *
        </Text>
      )}
    </Box>
  )
})
