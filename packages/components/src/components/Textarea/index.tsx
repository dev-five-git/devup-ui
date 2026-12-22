'use client'

import { Box, type DevupThemeTypography, Text } from '@devup-ui/react'
import { clsx } from 'clsx'
import { type ComponentProps, forwardRef, useId } from 'react'

import { joinIds } from '../../utils/dom'
import { pageFont } from '../../utils/pageFont'

interface TextareaProps extends ComponentProps<'textarea'> {
  typography?: keyof DevupThemeTypography
  error?: boolean
  errorMessage?: string
  classNames?: {
    container?: string
    textarea?: string
    errorMessage?: string
  }
  colors?: {
    primary?: string
    error?: string
    text?: string
    border?: string
    background?: string
    placeholder?: string
    focusRing?: string
    disabledBackground?: string
    disabledText?: string
  }
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      typography,
      error = false,
      errorMessage,
      colors,
      disabled,
      className,
      classNames,
      rows = 3,
      id,
      'aria-describedby': describedBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const errorMessageId = `${id ?? generatedId}-error`
    const showsError = error && !!errorMessage
    return (
      <Box
        className={classNames?.container}
        display="inline-block"
        pos="relative"
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleVars={{
          primary: colors?.primary,
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          textareaBackground: colors?.background,
          placeholder: colors?.placeholder,
          focusRing: colors?.focusRing,
          disabledBackground: colors?.disabledBackground,
          disabledText: colors?.disabledText,
        }}
        w="100%"
      >
        <Box
          ref={ref}
          _disabled={{
            _placeholder: {
              color:
                'var(--disabledText, var(--inputDisabledText, light-dark(#D6D7DE, #373737)))',
            },
            bg: 'var(--disabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))',
            borderColor: 'var(--border, light-dark(#E4E4E4, #434343))',
            color:
              'var(--disabledText, var(--inputDisabledText, light-dark(#D6D7DE, #373737)))',
            cursor: 'not-allowed',
            opacity: 0.5,
          }}
          _focus={{
            borderColor: 'var(--primary, light-dark(#674DC7, #8163E1))',
            boxShadow:
              '0 0 0 3px var(--focusRing, light-dark(rgba(103, 77, 199, 0.15), rgba(129, 99, 225, 0.25)))',
            outline: 'none',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              _hover: !disabled &&
                !error && {
                  borderColor: 'var(--primary, light-dark(#674DC7, #8163E1))',
                },
            },
          }}
          _placeholder={{
            color:
              'var(--placeholder, var(--inputPlaceholder, light-dark(#A9A8AB, #CBCBCB)))',
          }}
          aria-describedby={joinIds(describedBy, showsError && errorMessageId)}
          aria-invalid={error || undefined}
          as="textarea"
          // Not the background of the page, which a theme has as well
          bg="var(--textareaBackground, var(--inputBg, light-dark(#FFFFFF, #2E2E2E)))"
          borderColor="var(--border, light-dark(#E4E4E4, #434343))"
          borderRadius="8px"
          borderStyle="solid"
          borderWidth="1px"
          className={clsx(pageFont, className, classNames?.textarea)}
          color="var(--text, light-dark(#272727, #F6F6F6))"
          disabled={disabled}
          // Left to a typography that is given, which is under these
          fontSize={!typography && ['16px', null, null, null, '14px']}
          id={id}
          lineHeight={!typography && '1.5'}
          minH="80px"
          p="12px"
          rows={rows}
          selectors={{
            '&[aria-invalid="true"]': {
              borderColor: 'var(--error, light-dark(#D52B2E, #FF5B5E))',
            },
            '&[aria-invalid="true"]:focus': {
              borderColor: 'var(--error, light-dark(#D52B2E, #FF5B5E))',
              boxShadow:
                '0 0 0 3px var(--focusRing, light-dark(rgba(213, 43, 46, 0.2), rgba(255, 91, 94, 0.4)))',
            },
          }}
          styleOrder={1}
          transition="border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out"
          typography={typography}
          w="100%"
          {...props}
        />
        {showsError && (
          <Text
            bottom="-8px"
            className={classNames?.errorMessage}
            color="var(--error, light-dark(#D52B2E, #FF5B5E))"
            fontSize="12px"
            id={errorMessageId}
            left="0"
            pos="absolute"
            role="alert"
            styleOrder={1}
            transform="translateY(100%)"
          >
            {errorMessage}
          </Text>
        )}
      </Box>
    )
  },
)
