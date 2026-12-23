'use client'

import { Box, Flex } from '@devup-ui/react'
import { type ComponentProps, forwardRef, useId, useRef, useState } from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { FieldPopup } from '../../utils/FieldPopup'
import { FormValue } from '../../utils/FormValue'
import { useFieldPopup } from '../../utils/useFieldPopup'
import { useGroupName } from '../../utils/useGroupName'
import { hexOf, readCss, readHex } from './color'
import { ColorDialog, type ColorDialogLabels } from './ColorDialog'
import { ColorPanel, overChecks } from './ColorPanel'
import { ColorText } from './ColorText'
import { isFull } from './formats'

export interface ColorPickerLabels extends Partial<ColorDialogLabels> {
  /** Names the button that opens the panel, along with the color there is */
  open?: string
}

export interface ColorPickerProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'defaultValue' | 'onChange'
> {
  /** The color as `#774CC5`, or nothing, for a controlled picker */
  value?: string
  /** The color at first, for an uncontrolled picker */
  defaultValue?: string
  /** Called with the color, as the user drags over the panel or types it */
  onChange?: (value: string) => void
  /** Whether a color can be transparent, as `#774CC580` */
  alpha?: boolean
  name?: string
  form?: string
  /** Whether a form around it asks for a color before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  labels?: ColorPickerLabels
  classNames?: {
    button?: string
    input?: string
    panel?: string
    errorMessage?: string
  }
  colors?: {
    primary?: string
    primaryFocus?: string
    error?: string
    text?: string
    caption?: string
    border?: string
    /** Behind the panel */
    background?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
  }
}

const LABELS = {
  alpha: 'Opacity',
  area: 'Saturation and brightness',
  brightness: 'Brightness',
  cancel: 'Cancel',
  code: 'Color code',
  confirm: 'Confirm',
  format: 'Format',
  hue: 'Hue',
  open: 'Choose a color',
  saturation: 'Saturation',
  title: 'Choose a color',
}

const PRIMARY = '#674DC7'

/** A field for a color that is typed as a HEX code, or picked in a panel */
export const ColorPicker = forwardRef<HTMLDivElement, ColorPickerProps>(
  function ColorPicker(
    {
      value: valueProp,
      defaultValue = '',
      onChange,
      alpha = false,
      name,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      labels,
      className,
      classNames,
      colors,
      id: idProp,
      onBlur,
      'aria-describedby': describedBy,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const id = idProp ?? generatedId
    const [innerValue, setInnerValue] = useState(defaultValue)
    const color = readHex(valueProp ?? innerValue)
    const value = color ? `#${hexOf(color, alpha)}` : ''
    const words = { ...LABELS, ...labels }
    const popup = useFieldPopup(disabled)
    const showsError = error && !!errorMessage
    const swatchRef = useRef<HTMLSpanElement>(null)
    const [start, setStart] = useState(PRIMARY)
    useGroupName(popup.rootRef, id, ariaLabel, labelledBy)

    const change = (next: string) => {
      setInnerValue(next)
      onChange?.(next)
    }

    const text = disabled
      ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
      : 'var(--text, light-dark(#1B1B21, #FAFAFB))'

    return (
      <Box
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        role="group"
        {...props}
        ref={mergeRefs(ref, popup.rootRef)}
        className={className}
        display="inline-flex"
        flexDirection="column"
        maxW="100%"
        onBlur={(event) => {
          onBlur?.(event)
          popup.handleBlur(event)
        }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryFocus: colors?.primaryFocus,
          error: colors?.error,
          text: colors?.text,
          caption: colors?.caption,
          border: colors?.border,
          containerBackground: colors?.background,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
        }}
      >
        <Box pos="relative" styleOrder={1}>
          <FormValue
            disabled={disabled}
            form={form}
            name={name}
            onFill={(text) => {
              if (readHex(text)) change(text)
            }}
            onFocus={() => document.getElementById(id)?.focus()}
            onReset={() => setInnerValue(defaultValue)}
            required={required}
            value={value}
          />
          <Flex ref={popup.fieldRef} gap="8px" pos="relative" styleOrder={1}>
            <Box
              ref={popup.buttonRef}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: !disabled &&
                    !error && {
                      borderColor:
                        'var(--primary, light-dark(#634AF8, #7B6CFE))',
                    },
                },
              }}
              aria-controls={
                popup.open && !popup.touch ? `${id}-panel` : undefined
              }
              aria-expanded={popup.open}
              aria-haspopup="dialog"
              aria-label={value ? `${words.open}, ${value}` : words.open}
              as="button"
              bg={
                disabled
                  ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
                  : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
              }
              border="1px solid"
              borderColor={
                error
                  ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                  : 'var(--border, light-dark(#E6E6E9, #43434C))'
              }
              borderRadius="8px"
              boxSize="40px"
              boxSizing="border-box"
              className={classNames?.button}
              cursor={disabled ? 'not-allowed' : 'pointer'}
              disabled={disabled}
              flexShrink="0"
              onClick={() => {
                setStart(
                  readCss(getComputedStyle(swatchRef.current!).color) ??
                    PRIMARY,
                )
                popup.toggle()
              }}
              p="5px"
              styleOrder={1}
              type="button"
            >
              <Box
                ref={swatchRef}
                as="span"
                borderRadius="4px"
                boxSize="100%"
                display="block"
                opacity={disabled ? 0.5 : 1}
                // Its own color is not seen, but tells the main one of the theme
                style={{
                  background: overChecks(value),
                  color: 'var(--primary, #674DC7)',
                }}
                styleOrder={1}
              />
            </Box>
            <Flex
              _focusWithin={
                !error && {
                  borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
                }
              }
              _media={{
                '(hover: hover)': {
                  _hover: !disabled &&
                    !error && {
                      borderColor:
                        'var(--primary, light-dark(#634AF8, #7B6CFE))',
                    },
                },
              }}
              alignItems="center"
              as="label"
              bg={
                disabled
                  ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
                  : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
              }
              border="1px solid"
              borderColor={
                error
                  ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                  : 'var(--border, light-dark(#E6E6E9, #43434C))'
              }
              borderRadius="8px"
              boxSizing="border-box"
              color={text}
              cursor={disabled ? 'not-allowed' : 'text'}
              fontSize="14px"
              gap="8px"
              h="40px"
              letterSpacing="-0.02em"
              minW={alpha ? '112px' : '92px'}
              px="11px"
              styleOrder={1}
            >
              <Box aria-hidden as="span" opacity="0.4" styleOrder={1}>
                #
              </Box>
              <ColorText
                aria-describedby={joinIds(
                  describedBy,
                  showsError && `${id}-error`,
                )}
                aria-invalid={error || undefined}
                aria-label={words.code}
                aria-required={required || undefined}
                className={classNames?.input}
                disabled={disabled}
                hug
                id={id}
                onText={(typed, done) => {
                  if (!typed.trim()) {
                    if (value) change('')
                    return true
                  }
                  const next = readHex(typed)
                  if (!next || (!done && !isFull(typed, alpha))) return false
                  const code = `#${hexOf(next, alpha)}`
                  if (code !== value) change(code)
                  return true
                }}
                value={value.slice(1)}
              />
            </Flex>
          </Flex>
          {!popup.touch && (popup.open || popup.leaving) && (
            <FieldPopup
              className={classNames?.panel}
              id={`${id}-panel`}
              label={words.title}
              popup={popup}
              radius={6}
              width={240}
            >
              <ColorPanel
                key={popup.count}
                alpha={alpha}
                labels={words}
                onChange={change}
                start={start}
                touch={false}
                value={value}
              />
            </FieldPopup>
          )}
          <ColorDialog
            key={popup.count}
            alpha={alpha}
            className={classNames?.panel}
            labels={words}
            onCancel={popup.closeToButton}
            onConfirm={(next) => {
              if (next !== value) change(next)
              popup.closeToButton()
            }}
            open={popup.open && popup.touch}
            start={start}
            value={value}
          />
        </Box>
        {showsError && (
          <FieldError
            className={classNames?.errorMessage}
            id={`${id}-error`}
            wide
          >
            {errorMessage}
          </FieldError>
        )}
      </Box>
    )
  },
)
