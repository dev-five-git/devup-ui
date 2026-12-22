'use client'

import { Box, Flex, Input } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  useEffect,
  useRef,
  useState,
} from 'react'

import { mergeRefs } from '../../utils/dom'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { snap, typedNumber } from './values'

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
    /** Around the handle under the mouse */
    primary20?: string
    /** Around the handle that is focused or pressed */
    primary50?: string
    text?: string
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
          ? 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))'
          : 'var(--text, light-dark(#272727, #F6F6F6))'
      }
      flexShrink="0"
      fontSize={['15px', null, null, null, '16px']}
      letterSpacing="-0.01em"
      lineHeight="24px"
      styleOrder={1}
    >
      {text}
    </Box>
  )

  return (
    <Box
      className={classNames?.container}
      containerType="inline-size"
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        primary20: colors?.primary20,
        primary50: colors?.primary50,
        text: colors?.text,
        sliderTrack: colors?.track,
        border: colors?.border,
        sliderHandle: colors?.handle,
        inputBackground: colors?.inputBackground,
        inputDisabledBackground: colors?.inputDisabledBackground,
        inputDisabledText: colors?.inputDisabledText,
        inputIcon: colors?.disabledPrimary,
      }}
      w="100%"
    >
      <Flex
        _container={{
          '(min-width: 480px)': { alignItems: 'center', flexDirection: 'row' },
        }}
        flexDirection="column"
        gap="16px"
        styleOrder={1}
      >
        {showInput && (
          <ValueField
            className={classNames?.input}
            disabled={disabled}
            label={inputLabel}
            onValue={(next) => change(snap(next, min, max, step))}
            value={value}
          />
        )}
        <Flex
          _container={{ '(min-width: 480px)': { gap: '20px' } }}
          alignItems="center"
          flex="1"
          gap="10px"
          minW="0"
          styleOrder={1}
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
                        '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary20, light-dark(#614FC433, #7D6DD833))',
                    },
                  '&:hover:enabled:not(:active, :focus-visible)::-moz-range-thumb':
                    {
                      boxShadow:
                        '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary20, light-dark(#614FC433, #7D6DD833))',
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
                bg: 'linear-gradient(to right, var(--sliderFill) calc(8px + var(--sliderShare) * (100% - 16px)), var(--sliderTrack, var(--border, light-dark(#E4E4E4, #434343))) 0)',
                borderRadius: '100px',
                h: '6px',
              },
              '&::-moz-range-track': {
                bg: 'linear-gradient(to right, var(--sliderFill) calc(8px + var(--sliderShare) * (100% - 16px)), var(--sliderTrack, var(--border, light-dark(#E4E4E4, #434343))) 0)',
                borderRadius: '100px',
                h: '6px',
              },
              '&::-webkit-slider-thumb': {
                appearance: 'none',
                bg: 'var(--sliderHandle, #FFFFFF)',
                border: 'none',
                borderRadius: '100px',
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px transparent',
                boxSize: '16px',
                mt: '-5px',
                transition: 'box-shadow 150ms ease-out',
              },
              '&::-moz-range-thumb': {
                appearance: 'none',
                bg: 'var(--sliderHandle, #FFFFFF)',
                border: 'none',
                borderRadius: '100px',
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px transparent',
                boxSize: '16px',
                transition: 'box-shadow 150ms ease-out',
              },
              '&:focus-visible::-webkit-slider-thumb': {
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary50, light-dark(#614FC480, #7D6DD880))',
              },
              '&:active:enabled::-webkit-slider-thumb': {
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary50, light-dark(#614FC480, #7D6DD880))',
              },
              '&:focus-visible::-moz-range-thumb': {
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary50, light-dark(#614FC480, #7D6DD880))',
              },
              '&:active:enabled::-moz-range-thumb': {
                boxShadow:
                  '0 0 4px light-dark(#00000033, #FFFFFF66), 0 0 0 8px var(--primary50, light-dark(#614FC480, #7D6DD880))',
              },
            }}
            step={step}
            styleOrder={1}
            styleVars={{
              sliderFill: disabled
                ? 'var(--inputIcon, light-dark(#C3C2C8, #696A6F))'
                : 'var(--primary, light-dark(#674DC7, #8163E1))',
              sliderShare: String(share),
            }}
            // Up and down, a finger scrolls the page
            touchAction="pan-y"
            type="range"
            value={value}
          />
          {showRange && end(max, classNames?.max)}
        </Flex>
      </Flex>
    </Box>
  )
})

/** The field for the value, which takes what is typed once it is done */
function ValueField({
  className,
  disabled,
  label,
  onValue,
  value,
}: {
  className?: string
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
        bg: 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))',
        color: 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))',
      }}
      _focus={{
        borderColor: 'var(--primary, light-dark(#674DC7, #8163E1))',
        outline: 'none',
      }}
      aria-label={label}
      autoComplete="off"
      bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #2E2E2E)))"
      border="1px solid var(--border, light-dark(#E4E4E4, #434343))"
      borderRadius="6px"
      boxSizing="border-box"
      className={clsx(pageFont, iosText, className)}
      color="var(--text, light-dark(#272727, #F6F6F6))"
      disabled={disabled}
      flexShrink="0"
      fontSize={['14px', null, null, null, '15px']}
      h={['48px', null, null, null, '50px']}
      inputMode="decimal"
      letterSpacing={['-0.02em', null, null, null, '-0.03em']}
      lineHeight="1.2"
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
      styleOrder={1}
      type="text"
      value={draft ?? String(value)}
      w="100px"
    />
  )
}
