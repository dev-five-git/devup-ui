'use client'

import { Box, type DevupThemeTypography, Flex, Text } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { useAutoHeight } from '../../utils/useAutoHeight'

interface TextareaProps extends ComponentProps<'textarea'> {
  typography?: keyof DevupThemeTypography
  error?: boolean
  errorMessage?: string
  /** How many rows it has at least. It grows with its text */
  rows?: number
  /** How many rows it grows to before it scrolls */
  maxRows?: number
  /** Whether it tells how long its text is, of `maxLength` if there is one */
  showCount?: boolean
  classNames?: {
    container?: string
    textarea?: string
    errorMessage?: string
    count?: string
  }
  colors?: {
    primary?: string
    error?: string
    text?: string
    caption?: string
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
      maxRows,
      maxLength,
      showCount = false,
      value,
      defaultValue,
      onChange,
      style,
      id,
      'aria-describedby': describedBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const errorMessageId = `${id ?? generatedId}-error`
    const showsError = error && !!errorMessage
    const areaRef = useRef<HTMLTextAreaElement>(null)
    useAutoHeight(areaRef, value, style?.height === undefined)
    const [typed, setTyped] = useState(String(defaultValue ?? '').length)
    const count = value === undefined ? typed : String(value ?? '').length
    useEffect(() => {
      const owner = areaRef.current?.form
      const reset = () => setTyped(String(defaultValue ?? '').length)
      owner?.addEventListener('reset', reset)
      return () => owner?.removeEventListener('reset', reset)
    }, [defaultValue])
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
          caption: colors?.caption,
          border: colors?.border,
          textareaBackground: colors?.background,
          placeholder: colors?.placeholder,
          focusRing: colors?.focusRing,
          disabledBackground: colors?.disabledBackground,
          disabledText: colors?.disabledText,
          textareaRows: rows,
          textareaMaxRows: maxRows,
        }}
        w="100%"
      >
        <Box
          ref={mergeRefs(ref, areaRef)}
          _disabled={{
            _placeholder: {
              color:
                'var(--disabledText, var(--inputDisabledText, light-dark(#93939B, #595963)))',
            },
            bg: 'var(--disabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
            borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
            color:
              'var(--disabledText, var(--inputDisabledText, light-dark(#93939B, #595963)))',
            cursor: 'not-allowed',
          }}
          _focus={{
            bg:
              !error &&
              'var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent)))',
            borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
            boxShadow: colors?.focusRing && '0 0 0 3px var(--focusRing)',
            // Only seen where the system has colors of its own, which hide that of the border
            outline: '2px solid transparent',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              _hover: !disabled &&
                !error && {
                  borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
                },
            },
          }}
          _placeholder={{
            color:
              'var(--placeholder, var(--inputPlaceholder, light-dark(#75757F, #93939B)))',
            fontSize: !typography && ['13px', null, null, null, '14px'],
            letterSpacing: !typography && '-0.02em',
            opacity: 1,
          }}
          // Where a scrollbar has no parts to draw
          _supports={{
            'not selector(::-webkit-scrollbar)': {
              scrollbarColor:
                'var(--primary, #634AF8) var(--border, light-dark(#E6E6E9, #43434C))',
              scrollbarWidth: 'thin',
            },
          }}
          aria-describedby={joinIds(
            describedBy,
            showsError && errorMessageId,
            showCount && `${id ?? generatedId}-count`,
          )}
          aria-invalid={error || undefined}
          as="textarea"
          // Not the background of the page, which a theme has as well
          bg="var(--textareaBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          borderColor="var(--border, light-dark(#E6E6E9, #43434C))"
          borderRadius="8px"
          borderStyle="solid"
          borderWidth="1px"
          className={clsx(
            pageFont,
            !typography && iosText,
            className,
            classNames?.textarea,
          )}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          disabled={disabled}
          display="block"
          fieldSizing="content"
          // Left to a typography that is given, which is under these
          fontSize={!typography && '14px'}
          id={id}
          letterSpacing={!typography && '-0.02em'}
          lineHeight={!typography && '1.2'}
          // The rows, the room over and under them and the lines around it
          maxH={
            maxRows !== undefined && [
              'calc(var(--textareaMaxRows) * 1lh + 28px)',
              null,
              null,
              null,
              'calc(var(--textareaMaxRows) * 1lh + 32px)',
            ]
          }
          maxLength={maxLength}
          minH={
            rows === undefined
              ? ['280px', null, null, null, '200px']
              : [
                  'calc(var(--textareaRows) * 1lh + 28px)',
                  null,
                  null,
                  null,
                  'calc(var(--textareaRows) * 1lh + 32px)',
                ]
          }
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => {
            setTyped(event.target.value.length)
            onChange?.(event)
          }}
          px="11px"
          py={['13px', null, null, null, '15px']}
          resize="none"
          rows={rows}
          selectors={{
            // 4px wide, and 4px from the line around it
            '&::-webkit-scrollbar': { w: '12px' },
            '&::-webkit-scrollbar-thumb': {
              bg: 'var(--primary, #634AF8)',
              backgroundClip: 'content-box',
              border: '4px solid transparent',
              borderRadius: '6px',
            },
            '&::-webkit-scrollbar-track': {
              bg: 'var(--border, light-dark(#E6E6E9, #43434C))',
              backgroundClip: 'content-box',
              border: '4px solid transparent',
              borderRadius: '6px',
            },
            '&[aria-invalid="true"]': {
              borderColor: 'var(--error, light-dark(#DB0F50, #FA6F84))',
            },
            '&[aria-invalid="true"]:focus': {
              borderColor: 'var(--error, light-dark(#DB0F50, #FA6F84))',
            },
          }}
          style={style}
          styleOrder={1}
          transition="border-color 0.15s ease-in-out, background-color 0.15s ease-in-out"
          typography={typography}
          w="100%"
          {...(value === undefined ? { defaultValue } : { value })}
          {...props}
        />
        {(showsError || showCount) && (
          <Flex gap="10px" mt={['6px', null, null, null, '8px']} styleOrder={1}>
            {showsError && (
              <FieldError
                className={classNames?.errorMessage}
                id={errorMessageId}
                inRow
              >
                {errorMessage}
              </FieldError>
            )}
            {showCount && (
              <Text
                className={classNames?.count}
                color="var(--caption, light-dark(#595963, #D4D4D9))"
                flexShrink="0"
                fontSize={['13px', null, null, null, '14px']}
                id={`${id ?? generatedId}-count`}
                letterSpacing="-0.02em"
                lineHeight="1.2"
                ml="auto"
                styleOrder={1}
              >
                {maxLength === undefined ? count : `${count}/${maxLength}`}
              </Text>
            )}
          </Flex>
        )}
      </Box>
    )
  },
)
