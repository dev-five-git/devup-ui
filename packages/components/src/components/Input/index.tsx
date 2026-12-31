'use client'

import {
  Box,
  Button,
  Center,
  DevupThemeTypography,
  Input as DevupInput,
} from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react'

import { clearSquare } from '../../utils/clearSquare'
import { clsx } from '../../utils/clsx'
import { clearInput, joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { IconX } from '../../utils/icons'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'

export interface InputProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'width'
> {
  type?: Exclude<ComponentProps<'input'>['type'], 'file'>
  typography?: keyof DevupThemeTypography
  /** Pixels, or a CSS width such as "100%". 200 pixels without it, and no wider than what it is in */
  width?: number | string
  error?: boolean
  errorMessage?: string
  allowClear?: boolean
  classNames?: {
    container?: string
    input?: string
    icon?: string
    end?: string
    errorMessage?: string
  }
  onClear?: () => void
  /** Names of what has no text */
  labels?: { clear?: string }
  colors?: {
    primary?: string
    error?: string
    text?: string
    /** @deprecated Has no effect: the button that clears it has no circle */
    base?: string
    /** Of its icon and of the button that clears it */
    iconBold?: string
    border?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    inputPlaceholder?: string
    /** Of the field with focus, which has the background of any other without it */
    primaryBackground?: string
    /** Of the ring around it with focus */
    primaryFocus?: string
    /** @deprecated Has no effect: the button that clears it has no circle */
    negative20?: string
  }
  icon?: React.ReactNode
  /**
   * What is in the field at its end, after the clear button: a unit such as "km",
   * the time that is left, or a small button. A press on what is no control goes to the field.
   */
  end?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    defaultValue = '',
    value: valueProp,
    onChange: onChangeProp,
    typography,
    width,
    end,
    error = false,
    errorMessage,
    allowClear = true,
    icon,
    colors,
    disabled,
    className,
    classNames,
    readOnly,
    onClear,
    labels,
    id,
    'aria-describedby': describedBy,
    ...props
  },
  ref,
) {
  const [value, setValue] = useState(defaultValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const generatedId = useId()
  const endRef = useRef<HTMLDivElement>(null)
  const [endWidth, setEndWidth] = useState(0)
  const hasEnd = !!end
  // The text and the clear button end before it, however wide its words are
  useBrowserLayoutEffect(() => {
    const element = endRef.current
    if (!element) {
      setEndWidth(0)
      return
    }
    const measure = () => setEndWidth(element.offsetWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasEnd])
  const errorMessageId = `${id ?? generatedId}-error`
  const showsError = error && !!errorMessage

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value)
    onChangeProp?.(e)
  }

  const handleClear = () => {
    const input = inputRef.current
    if (input) {
      clearInput(input)
      input.focus()
    }
    onClear?.()
  }

  const innerValue = valueProp ?? value

  const clearButtonVisible =
    !!innerValue && !disabled && allowClear && !readOnly

  return (
    <Box
      className={classNames?.container}
      display="inline-flex"
      flexDirection="column"
      maxW="100%"
      selectors={{ '&, & *': { boxSizing: 'border-box' } }}
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        error: colors?.error,
        text: colors?.text,
        inputIcon: colors?.iconBold,
        border: colors?.border,
        inputBackground: colors?.inputBackground,
        inputDisabledBackground: colors?.inputDisabledBackground,
        inputDisabledText: colors?.inputDisabledText,
        inputPlaceholder: colors?.inputPlaceholder,
        primaryBackground: colors?.primaryBackground,
        // That of the theme belongs to its own `primary`
        primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
        inputWidth: typeof width === 'number' ? `${width}px` : width,
        // 4px after it and 8px before it, in place of 12px
        inputEnd: hasEnd ? `${endWidth}px` : '0px',
      }}
      w={width !== undefined && 'var(--inputWidth)'}
    >
      <Box display="flex" pos="relative" styleOrder={1}>
        {icon && (
          <Center
            aria-hidden
            boxSize="16px"
            className={classNames?.icon}
            color={
              disabled
                ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                : 'var(--inputIcon, light-dark(#75757F, #93939B))'
            }
            left="12px"
            // A press on it is one on the field under it, which has the cursor of text
            pointerEvents="none"
            pos="absolute"
            selectors={{ '& :is(a, button)': { pointerEvents: 'auto' } }}
            styleOrder={1}
            top="50%"
            transform="translateY(-50%)"
          >
            {icon}
          </Center>
        )}
        <DevupInput
          ref={mergeRefs(ref, inputRef)}
          _disabled={{
            _placeholder: {
              color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
            },
            bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
            borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
            color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
            cursor: 'not-allowed',
            // Safari on iOS draws one that is disabled at 40%
            opacity: 1,
          }}
          _focus={{
            bg:
              !error &&
              colors?.primaryBackground &&
              'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
            borderColor: error
              ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
              : 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
            boxShadow: error
              ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
              : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
            // Shadows are not drawn in forced colors, where this one is
            outline: '2px solid transparent',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:focus)': !error &&
                  !disabled && {
                    borderColor:
                      'var(--borderBold, light-dark(#93939B, #75757F))',
                  },
              },
            },
          }}
          _motionReduce={{ transition: 'none' }}
          _placeholder={{
            color: 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
            fontSize: !typography && '14px',
            letterSpacing: !typography && '-0.02em',
            opacity: 1,
          }}
          aria-describedby={joinIds(describedBy, showsError && errorMessageId)}
          aria-invalid={error || undefined}
          bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          borderColor={
            error
              ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
              : 'var(--border, light-dark(#D4D4D9, #595963))'
          }
          borderRadius="8px"
          borderStyle="solid"
          borderWidth="1px"
          caretColor="var(--primaryLine, var(--primary, #634AF8))"
          className={clsx(
            pageFont,
            !typography && iosText,
            className,
            classNames?.input,
          )}
          color="var(--text, light-dark(#1B1B21, #FAFAFB))"
          cursor="text"
          disabled={disabled}
          display="block"
          // Left to a typography that is given, which is under these
          fontSize={!typography && '14px'}
          h="40px"
          id={id}
          letterSpacing={!typography && '-0.02em'}
          lineHeight={!typography && '20px'}
          maxW="100%"
          onChange={handleChange}
          pl={icon ? '35px' : '11px'}
          // Room for the button that clears it while it is there
          pr={
            clearButtonVisible
              ? 'calc(35px + var(--inputEnd))'
              : 'calc(11px + var(--inputEnd))'
          }
          py="9px"
          readOnly={readOnly}
          selectors={{
            '&:lang(ja)::placeholder': { letterSpacing: !typography && '0' },
            '&:lang(ja)': { letterSpacing: !typography && '0' },
          }}
          styleOrder={1}
          transition="border-color 0.15s, box-shadow 0.15s"
          typography={typography}
          value={innerValue}
          w={width === undefined ? '200px' : '100%'}
          {...props}
        />
        {(clearButtonVisible || end) && (
          // Where the field ends, which is before what it is in does where that is wider
          <Box flexShrink="0" pos="relative" styleOrder={1} w="0">
            {clearButtonVisible && (
              <ClearButton
                aria-label={labels?.clear}
                onClick={handleClear}
                // The focus stays in the field, and what shows it
                onMouseDown={(event) => event.preventDefault()}
              />
            )}
            {end && (
              <Box
                ref={endRef}
                className={classNames?.end}
                color={
                  disabled
                    ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                    : 'var(--inputIcon, light-dark(#75757F, #93939B))'
                }
                fontSize="14px"
                letterSpacing="-0.02em"
                lineHeight="20px"
                pointerEvents="none"
                pos="absolute"
                // Words end where those of the field do, 12px before it
                pr={typeof end === 'string' && '8px'}
                right="4px"
                selectors={{
                  '& :is(a, button, input, select, [role="button"], [tabindex])':
                    { pointerEvents: 'auto' },
                  '&:lang(ja)': { letterSpacing: '0' },
                }}
                styleOrder={1}
                top="50%"
                transform="translateY(-50%)"
                w="max-content"
              >
                {end}
              </Box>
            )}
          </Box>
        )}
      </Box>
      {showsError && (
        <FieldError className={classNames?.errorMessage} id={errorMessageId}>
          {errorMessage}
        </FieldError>
      )}
    </Box>
  )
})

export function ClearButton({
  'aria-label': label = 'Clear',
  className,
  ...props
}: ComponentProps<'button'>) {
  return (
    <Button
      // Larger to press than it looks
      _before={{ content: '""', inset: '-8px', pos: 'absolute' }}
      _focusVisible={{
        outline:
          '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
        outlineOffset: '2px',
      }}
      aria-label={label}
      bg="transparent"
      border="none"
      borderRadius="2px"
      boxSize="16px"
      className={clsx(clearSquare, className)}
      color="var(--inputIcon, light-dark(#75757F, #93939B))"
      cursor="pointer"
      display="flex"
      p="0"
      pos="absolute"
      right="calc(12px + var(--inputEnd, 0px))"
      styleOrder={1}
      top="50%"
      transform="translateY(-50%)"
      type="button"
      {...props}
    >
      <IconX />
    </Button>
  )
}
