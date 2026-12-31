'use client'

import { Box, css } from '@devup-ui/react'
import { type ComponentProps, forwardRef, useId, useRef, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { FieldFrame } from '../../utils/FieldFrame'
import { FieldPopup } from '../../utils/FieldPopup'
import { FormValue } from '../../utils/FormValue'
import { IconChevronDown } from '../../utils/icons'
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
  /** Whether the panel shows the color beside its code, as a finger covers the handle it drags */
  swatch?: boolean
  name?: string
  form?: string
  /** Whether a form around it asks for a color before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  /** Pixels, or a CSS width such as "100%". No wider than what it is in */
  width?: number | string
  labels?: ColorPickerLabels
  classNames?: {
    field?: string
    button?: string
    input?: string
    panel?: string
    swatch?: string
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
  blue: 'Blue',
  brightness: 'Brightness',
  cancel: 'Cancel',
  code: 'Color code',
  confirm: 'Confirm',
  format: 'Format',
  green: 'Green',
  hue: 'Hue',
  lightness: 'Lightness',
  open: 'Choose a color',
  red: 'Red',
  saturation: 'Saturation',
  title: 'Choose a color',
}

const PRIMARY = '#634AF8'
/** Room for the arrow at the end of the field, and 8px before it */
const beforeArrow = css({ mr: '24px', styleOrder: 2 })

/** A field for a color that is typed as a HEX code, or picked in a panel */
export const ColorPicker = forwardRef<HTMLDivElement, ColorPickerProps>(
  function ColorPicker(
    {
      value: valueProp,
      defaultValue = '',
      onChange,
      alpha = false,
      swatch = false,
      name,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      width = 200,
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
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          // Those of the theme belong to its own `primary`
          primaryActive: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          primaryHover: colors?.primary && 'initial',
          error: colors?.error,
          text: colors?.text,
          caption: colors?.caption,
          border: colors?.border,
          containerBackground: colors?.background,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          colorWidth: typeof width === 'number' ? `${width}px` : width,
        }}
        w="var(--colorWidth)"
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
          <FieldFrame
            className={classNames?.field}
            disabled={disabled}
            frameRef={popup.fieldRef}
            invalid={error}
            onMouseDown={(event) => {
              // The room beside the text belongs to it
              if (event.target !== event.currentTarget || disabled) return
              event.preventDefault()
              document.getElementById(id)?.focus()
            }}
            open={popup.open}
          >
            <Box
              ref={popup.buttonRef}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                outlineOffset: '2px',
              }}
              aria-controls={
                popup.open && !popup.touch ? `${id}-panel` : undefined
              }
              aria-expanded={popup.open}
              aria-haspopup="dialog"
              aria-label={value ? `${words.open}, ${value}` : words.open}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="4px"
              boxSize="24px"
              className={classNames?.button}
              cursor={disabled ? 'not-allowed' : 'pointer'}
              disabled={disabled}
              flexShrink="0"
              // 8px from the end of the field
              ml="-2px"
              onClick={() => {
                setStart(
                  readCss(getComputedStyle(swatchRef.current!).color) ??
                    PRIMARY,
                )
                popup.toggle()
              }}
              p="0"
              styleOrder={1}
              type="button"
            >
              <Box
                ref={swatchRef}
                as="span"
                borderRadius="4px"
                boxShadow="inset 0 0 0 1px var(--border, light-dark(#E6E6E9, #43434C))"
                boxSize="100%"
                display="block"
                opacity={disabled ? 0.5 : 1}
                // Its own color is not seen, but tells the main one of the theme
                style={{
                  background: overChecks(value),
                  color: 'var(--primary, #634AF8)',
                }}
                styleOrder={1}
              />
              {/* A part of the button at the other end of the field, larger to press than it looks */}
              <Box
                _before={{ content: '""', inset: '-8px', pos: 'absolute' }}
                as="span"
                color={
                  disabled
                    ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                    : 'var(--inputIcon, light-dark(#75757F, #93939B))'
                }
                display="flex"
                pos="absolute"
                right="11px"
                styleOrder={1}
                top="calc(50% - 8px)"
              >
                <IconChevronDown
                  className={css({
                    _motionReduce: { transition: 'none' },
                    transform: popup.open ? 'rotate(180deg)' : 'none',
                    transition: popup.open
                      ? 'transform 200ms ease-out'
                      : 'transform 150ms ease-in',
                  })}
                />
              </Box>
            </Box>
            <ColorText
              aria-describedby={joinIds(
                describedBy,
                showsError && `${id}-error`,
              )}
              aria-invalid={error || undefined}
              aria-label={words.code}
              aria-required={required || undefined}
              className={clsx(beforeArrow, classNames?.input)}
              disabled={disabled}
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
              placeholder="#HEX"
              value={value}
            />
          </FieldFrame>
          {!popup.touch && (popup.open || popup.leaving) && (
            <FieldPopup
              className={classNames?.panel}
              id={`${id}-panel`}
              label={words.title}
              popup={popup}
              width={256}
            >
              <ColorPanel
                key={popup.count}
                alpha={alpha}
                labels={words}
                onChange={change}
                start={start}
                swatch={swatch}
                swatchClassName={classNames?.swatch}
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
            swatch={swatch}
            swatchClassName={classNames?.swatch}
            value={value}
          />
        </Box>
        {showsError && (
          <FieldError className={classNames?.errorMessage} id={`${id}-error`}>
            {errorMessage}
          </FieldError>
        )}
      </Box>
    )
  },
)
