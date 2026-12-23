'use client'

import {
  Box,
  Button,
  Center,
  DevupThemeTypography,
  Input as DevupInput,
} from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  type ForwardRefExoticComponent,
  type ReactNode,
  type RefAttributes,
  useId,
  useRef,
  useState,
} from 'react'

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
    errorMessage?: string
  }
  onClear?: () => void
  /** Names of what has no text */
  labels?: { clear?: string }
  colors?: {
    primary?: string
    error?: string
    text?: string
    base?: string
    iconBold?: string
    border?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    inputPlaceholder?: string
    primaryBackground?: string
    primaryFocus?: string
    negative20?: string
  }
  icon?: React.ReactNode
}

interface InputFieldProps extends InputProps {
  /** What is in the field at its end, after the clear button */
  end?: ReactNode
}

/** An `Input` that can have something in it at its end, for the components here */
export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(
  function InputField(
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
        styleVars={{
          primary: colors?.primary,
          error: colors?.error,
          text: colors?.text,
          base: colors?.base,
          iconBold: colors?.iconBold,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          inputPlaceholder: colors?.inputPlaceholder,
          primaryBackground: colors?.primaryBackground,
          primaryFocus: colors?.primaryFocus,
          negative20: colors?.negative20,
          inputWidth: typeof width === 'number' ? `${width}px` : width,
          // 5px after it and 10px before it, in place of 12px
          inputEnd: hasEnd ? `${endWidth + 3}px` : '0px',
        }}
        w={width !== undefined && 'var(--inputWidth)'}
      >
        <Box display="flex" pos="relative" styleOrder={1}>
          {icon && (
            <Center
              aria-hidden
              boxSize="24px"
              className={classNames?.icon}
              color="var(--iconBold, light-dark(#8D8C9A, #666577))"
              left="12px"
              opacity={disabled ? 0.3 : 1}
              pos="absolute"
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
              border: '1px solid var(--border, light-dark(#E6E6E9, #43434C))',
              color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
            }}
            _focus={{
              bg: !error && [
                null,
                null,
                null,
                null,
                'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
              ],
              border: error
                ? '1px solid var(--error, light-dark(#DB0F50, #FA6F84))'
                : '1px solid var(--primary, light-dark(#634AF8, #7B6CFE))',
              // Only seen where the system has colors of its own, which hide that of the border
              outline: '2px solid transparent',
            }}
            // A touch leaves hover behind
            _media={{
              '(hover: hover)': {
                _hover: !error &&
                  !disabled && {
                    border:
                      '1px solid var(--primary, light-dark(#634AF8, #7B6CFE))',
                  },
              },
            }}
            _placeholder={{
              color: 'var(--inputPlaceholder, light-dark(#75757F, #93939B))',
              fontSize: !typography && ['13px', null, null, null, '14px'],
              letterSpacing: !typography && '-0.02em',
              opacity: 1,
            }}
            aria-describedby={joinIds(
              describedBy,
              showsError && errorMessageId,
            )}
            aria-invalid={error || undefined}
            bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
            borderColor={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : 'var(--border, light-dark(#E6E6E9, #43434C))'
            }
            borderRadius="8px"
            borderStyle="solid"
            borderWidth="1px"
            caretColor="var(--primary, #634AF8)"
            className={clsx(
              pageFont,
              !typography && iosText,
              className,
              classNames?.input,
            )}
            color="var(--text, light-dark(#1B1B21, #FAFAFB))"
            disabled={disabled}
            display="block"
            // Left to a typography that is given, which is under these
            fontSize={!typography && '14px'}
            h="40px"
            id={id}
            letterSpacing={!typography && '-0.02em'}
            lineHeight={!typography && '1.2'}
            maxW="100%"
            onChange={handleChange}
            pl={icon ? '45px' : '11px'}
            // Room for the button that clears it while it is there
            pr={
              clearButtonVisible
                ? 'calc(41px + var(--inputEnd))'
                : 'calc(11px + var(--inputEnd))'
            }
            py="9px"
            readOnly={readOnly}
            styleOrder={1}
            transition="all 0.1s ease-in-out"
            typography={typography}
            value={innerValue}
            w={width === undefined ? '200px' : '100%'}
            {...props}
          />
          {(clearButtonVisible || end) && (
            // Where the field ends, which is before what it is in does where that is wider
            <Box flexShrink="0" pos="relative" styleOrder={1} w="0">
              {clearButtonVisible && (
                <ClearButton aria-label={labels?.clear} onClick={handleClear} />
              )}
              {end && (
                <Box
                  ref={endRef}
                  pos="absolute"
                  right="5px"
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
  },
)

export const Input = InputField as ForwardRefExoticComponent<
  InputProps & RefAttributes<HTMLInputElement>
>

export function ClearButton({
  'aria-label': label = 'Clear',
  ...props
}: ComponentProps<'button'>) {
  return (
    <Button
      // Larger to press than it looks
      _before={{ content: '""', inset: '-6px', pos: 'absolute' }}
      alignItems="center"
      aria-label={label}
      bg="var(--negative20, light-dark(#0003, #FFF6))"
      border="none"
      borderRadius="50%"
      boxSize="20px"
      color="var(--base, light-dark(#FFF, #000))"
      cursor="pointer"
      display="flex"
      justifyContent="center"
      p="2px"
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
