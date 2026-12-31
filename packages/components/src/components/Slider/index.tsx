'use client'

import { Box, Flex, Input } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  useEffect,
  useRef,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { longest, snap, typedNumber } from './values'

export interface SliderProps extends Omit<
  ComponentProps<'input'>,
  | 'defaultValue'
  | 'height'
  | 'max'
  | 'min'
  | 'onChange'
  | 'step'
  | 'type'
  | 'value'
  | 'width'
> {
  min?: number
  max?: number
  step?: number
  /** The value, for a controlled slider */
  value?: number
  /** The value at first, for an uncontrolled slider; `min` when left out */
  defaultValue?: number
  /** Called with every value on the way as the user moves the handle, and with the one typed */
  onChange?: (value: number) => void
  /** Whether there is a field to type the value into */
  showInput?: boolean
  /** Whether the ends are written beside the track */
  showRange?: boolean
  /** The accessible name of the field */
  inputLabel?: string
  classNames?: {
    container?: string
    input?: string
    min?: string
    max?: string
  }
  colors?: {
    primary?: string
    /** Of the ring around the handle with focus */
    primaryFocus?: string
    /** Around the handle under the mouse */
    primary20?: string
    /** Around the handle that is pressed, `primary20` when left out */
    primary50?: string
    text?: string
    /** Of the ends */
    caption?: string
    /** The part of the track that is not filled, `border` when left out */
    track?: string
    /** The line around the field */
    border?: string
    handle?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    /** The filled part of the track while it is disabled */
    disabledPrimary?: string
  }
}

/** A handle on a track for a number between two ends, with a field for the exact one */
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider(
  {
    min = 0,
    max = 100,
    step = 1,
    value: valueProp,
    defaultValue = min,
    onChange,
    showInput = true,
    showRange = true,
    inputLabel = 'Value',
    disabled,
    className,
    classNames,
    colors,
    onPointerCancel,
    onPointerDown,
    ...props
  },
  ref,
) {
  const [innerValue, setInnerValue] = useState(defaultValue)
  const value = snap(valueProp ?? innerValue, min, max, step)
  const rangeRef = useRef<HTMLInputElement>(null)
  const pressedAtRef = useRef(value)
  const share = max > min ? (value - min) / (max - min) : 0

  const change = (next: number) => {
    if (next === value) return
    setInnerValue(next)
    onChange?.(next)
  }

  // A form that is reset puts its own fields back, and this one with them
  useEffect(() => {
    const owner = rangeRef.current?.form
    const reset = () => setInnerValue(defaultValue)
    owner?.addEventListener('reset', reset)
    return () => owner?.removeEventListener('reset', reset)
  }, [defaultValue, props.form])

  const end = (text: number, name?: string) => (
    <Box
      aria-hidden
      as="span"
      className={name}
      color={
        disabled
          ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
          : 'var(--caption, light-dark(#595963, #D4D4D9))'
      }
      flexShrink="0"
      fontSize="12px"
      letterSpacing="-0.01em"
      lineHeight="16px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
    >
      {text}
    </Box>
  )

  return (
    <Flex
      alignItems="center"
      className={classNames?.container}
      gap="12px"
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        // That of the theme belongs to its own `primary`
        primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
        sliderHover: colors?.primary20,
        sliderPressed: colors?.primary50 ?? colors?.primary20,
        text: colors?.text,
        caption: colors?.caption,
        sliderTrack: colors?.track,
        border: colors?.border,
        sliderHandle: colors?.handle,
        inputBackground: colors?.inputBackground,
        inputDisabledBackground: colors?.inputDisabledBackground,
        inputDisabledText: colors?.inputDisabledText,
        toggleBg: colors?.disabledPrimary,
      }}
      w="100%"
    >
      {showRange && end(min, classNames?.min)}
      <Input
        {...props}
        ref={mergeRefs(ref, rangeRef)}
        // One rule for each browser: a selector one of them does not know drops the whole rule
        _media={{
          '(hover: hover)': {
            selectors: {
              '&:hover:enabled:not(:active, :focus-visible)::-webkit-slider-thumb':
                {
                  boxShadow:
                    '0 0 0 4px var(--sliderHover, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
                },
              '&:hover:enabled:not(:active, :focus-visible)::-moz-range-thumb':
                {
                  boxShadow:
                    '0 0 0 4px var(--sliderHover, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
                },
            },
          },
        }}
        appearance="none"
        bg="transparent"
        className={className}
        cursor={disabled ? 'not-allowed' : 'pointer'}
        disabled={disabled}
        flex="1"
        // As tall as what shows around the handle, for a finger to find it
        h="32px"
        m="-4px 0"
        max={max}
        min={min}
        minW="0"
        onChange={(event) => change(event.target.valueAsNumber)}
        onPointerCancel={(event) => {
          onPointerCancel?.(event)
          // The finger scrolls the page, though it moved the handle as it came down
          change(pressedAtRef.current)
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event)
          pressedAtRef.current = value
        }}
        outline="none"
        p="0"
        selectors={{
          '&::-webkit-slider-runnable-track': {
            bg: 'linear-gradient(to right, var(--sliderFill) calc(8px + var(--sliderShare) * (100% - 16px)), var(--sliderTrack, var(--border, light-dark(#E6E6E9, #43434C))) 0)',
            borderRadius: '2px',
            h: '4px',
          },
          '&::-moz-range-track': {
            bg: 'linear-gradient(to right, var(--sliderFill) calc(8px + var(--sliderShare) * (100% - 16px)), var(--sliderTrack, var(--border, light-dark(#E6E6E9, #43434C))) 0)',
            borderRadius: '2px',
            h: '4px',
          },
          '&::-webkit-slider-thumb': {
            appearance: 'none',
            bg: 'var(--sliderHandle, #FFFFFF)',
            border: '2px solid var(--sliderFill)',
            borderRadius: '100px',
            boxShadow: '0 0 0 4px transparent',
            boxSize: '16px',
            boxSizing: 'border-box',
            mt: '-6px',
            transition: 'box-shadow 150ms ease-out',
          },
          '&::-moz-range-thumb': {
            appearance: 'none',
            bg: 'var(--sliderHandle, #FFFFFF)',
            border: '2px solid var(--sliderFill)',
            borderRadius: '100px',
            boxShadow: '0 0 0 4px transparent',
            boxSize: '16px',
            boxSizing: 'border-box',
            transition: 'box-shadow 150ms ease-out',
          },
          '&:focus-visible::-webkit-slider-thumb': {
            outline:
              '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
            outlineOffset: '2px',
          },
          '&:active:enabled::-webkit-slider-thumb': {
            bg: 'var(--sliderFill)',
            boxShadow:
              '0 0 0 4px var(--sliderPressed, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
          },
          '&:focus-visible::-moz-range-thumb': {
            outline:
              '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
            outlineOffset: '2px',
          },
          '&:active:enabled::-moz-range-thumb': {
            bg: 'var(--sliderFill)',
            boxShadow:
              '0 0 0 4px var(--sliderPressed, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
          },
        }}
        step={step}
        styleOrder={1}
        styleVars={{
          sliderFill: disabled
            ? 'var(--toggleBg, light-dark(#93939B, #595963))'
            : 'var(--primaryLine, var(--primary, #634AF8))',
          sliderShare: String(share),
        }}
        // Up and down, a finger scrolls the page
        touchAction="pan-y"
        type="range"
        value={value}
      />
      {showRange && end(max, classNames?.max)}
      {showInput && (
        <ValueField
          className={classNames?.input}
          digits={longest(min, max, step)}
          disabled={disabled}
          label={inputLabel}
          onValue={(next) => change(snap(next, min, max, step))}
          value={value}
        />
      )}
    </Flex>
  )
})

/** The field for the value, which takes what is typed once it is done */
function ValueField({
  className,
  digits,
  disabled,
  label,
  onValue,
  value,
}: {
  className?: string
  /** Of the longest value there is */
  digits: number
  disabled?: boolean
  label: string
  onValue: (value: number) => void
  value: number
}) {
  const [draft, setDraft] = useState<string>()
  const take = () => {
    if (draft === undefined) return
    setDraft(undefined)
    const typed = typedNumber(draft)
    if (Number.isFinite(typed)) onValue(typed)
  }

  return (
    <Input
      _disabled={{
        bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))',
        borderColor: 'var(--border, light-dark(#E6E6E9, #43434C))',
        color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
      }}
      _focus={{
        borderColor:
          'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
        boxShadow:
          '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
      }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:focus, :disabled)': {
              borderColor: 'var(--borderBold, light-dark(#93939B, #75757F))',
            },
          },
        },
      }}
      _motionReduce={{ transition: 'none' }}
      aria-label={label}
      autoComplete="off"
      bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
      border="1px solid var(--border, light-dark(#D4D4D9, #595963))"
      borderRadius="8px"
      boxSizing="border-box"
      className={clsx(pageFont, iosText, className)}
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      disabled={disabled}
      flexShrink="0"
      fontSize="14px"
      // It is as wide with any value
      fontVariantNumeric="tabular-nums"
      h="40px"
      inputMode="decimal"
      letterSpacing="-0.02em"
      lineHeight="20px"
      onBlur={take}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        // Enter would submit the form around it
        event.preventDefault()
        take()
      }}
      px="11px"
      py="0"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      styleVars={{ sliderDigits: digits }}
      textAlign="center"
      transition="border-color 0.15s, box-shadow 0.15s"
      type="text"
      value={draft ?? String(value)}
      w="max(72px, calc(var(--sliderDigits) * 0.63em + 24px))"
    />
  )
}
