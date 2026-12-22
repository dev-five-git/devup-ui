'use client'

import { Box, type DevupThemeTypography } from '@devup-ui/react'
import { clsx } from 'clsx'
import { type ComponentProps, forwardRef, useId } from 'react'

import { joinIds } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { iosText } from '../../utils/iosText'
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
    /** Of a ring around it with focus, which it has only with this */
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
      rows,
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
        display="inline-flex"
        flexDirection="column"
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
          }}
          _focus={{
            bg: !error && 'var(--primaryBg, light-dark(#F4F3FA, #F4F3FA0D))',
            borderColor: 'var(--primary, light-dark(#674DC7, #8163E1))',
            boxShadow: colors?.focusRing && '0 0 0 3px var(--focusRing)',
            // Only seen where the system has colors of its own, which hide that of the border
            outline: '2px solid transparent',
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
            fontSize: !typography && ['13px', null, null, null, '14px'],
            letterSpacing: !typography && '-0.02em',
          }}
          aria-describedby={joinIds(describedBy, showsError && errorMessageId)}
          aria-invalid={error || undefined}
          as="textarea"
          // Not the background of the page, which a theme has as well
          bg="var(--textareaBackground, var(--inputBg, light-dark(#FFFFFF, #2E2E2E)))"
          borderColor="var(--border, light-dark(#E4E4E4, #434343))"
          borderRadius="6px"
          borderStyle="solid"
          borderWidth="1px"
          className={clsx(
            pageFont,
            !typography && iosText,
            className,
            classNames?.textarea,
          )}
          color="var(--text, light-dark(#272727, #F6F6F6))"
          disabled={disabled}
          display="block"
          // Left to a typography that is given, which is under these
          fontSize={!typography && ['14px', null, null, null, '15px']}
          id={id}
          letterSpacing={
            !typography && ['-0.02em', null, null, null, '-0.03em']
          }
          lineHeight={!typography && '1.2'}
          // Rows that are given say how tall it is
          minH={rows === undefined && ['280px', null, null, null, '200px']}
          px="11px"
          py={['13px', null, null, null, '15px']}
          rows={rows}
          selectors={{
            '&[aria-invalid="true"]': {
              borderColor: 'var(--error, light-dark(#D52B2E, #FF5B5E))',
            },
            '&[aria-invalid="true"]:focus': {
              borderColor: 'var(--error, light-dark(#D52B2E, #FF5B5E))',
            },
          }}
          styleOrder={1}
          transition="border-color 0.15s ease-in-out, background-color 0.15s ease-in-out"
          typography={typography}
          w="100%"
          {...props}
        />
        {showsError && (
          <FieldError className={classNames?.errorMessage} id={errorMessageId}>
            {errorMessage}
          </FieldError>
        )}
      </Box>
    )
  },
)
