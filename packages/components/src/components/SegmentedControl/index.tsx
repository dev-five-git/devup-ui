'use client'

import { Box, Input } from '@devup-ui/react'
import {
  type ComponentProps,
  type ForwardedRef,
  forwardRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useRef,
  useState,
} from 'react'

import { holdBoldWidth } from '../../utils/holdBoldWidth'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'

type SegmentValue = string | number | boolean

export interface SegmentedControlProps<T extends SegmentValue> extends Omit<
  ComponentProps<'div'>,
  'children' | 'defaultValue' | 'onChange' | 'ref' | 'role'
> {
  options: {
    value: T
    label: ReactNode
    disabled?: boolean
  }[]
  /** The value of the option chosen, for a controlled one */
  value?: T
  /** The value chosen at first, for an uncontrolled one */
  defaultValue?: T
  /** Called with the value of the option the user chooses */
  onChange?: (value: T) => void
  disabled?: boolean
  /** Whether each option is as wide as its own label, for labels of very different lengths. All are as wide as the widest without it. It gets no narrower than them, so put it in a box that scrolls where there may be less room */
  fit?: boolean
  /** The name its radios share, generated when not given */
  name?: string
  classNames?: {
    /** Behind the option that is chosen */
    thumb?: string
    option?: string
  }
  colors?: {
    primary?: string
    primaryFocus?: string
    /** Behind all of the options */
    background?: string
    /** Of an option */
    text?: string
    /** Of an option under the mouse */
    hoverBackground?: string
    /** Of the option that is chosen */
    selectedBackground?: string
    selectedBorder?: string
    selectedText?: string
    disabledText?: string
  }
}

/** What is behind the option that is chosen, and where it set off from: pixels between its sides and those of the option */
interface Slide {
  option: Element
  left: number
  right: number
  motion?: Animation
}

/** Slides it to an option from where it is, which is between two of them when it has not arrived yet */
function slideTo(option: Element, from: Slide, thumb: HTMLElement): Slide {
  const start = from.option.getBoundingClientRect()
  const end = option.getBoundingClientRect()
  // Without a layout there is nowhere to slide from
  if (!start.width || !end.width || prefersReducedMotion())
    return { option, left: 0, right: 0 }
  const ahead = 1 - (from.motion?.effect?.getComputedTiming().progress ?? 1)
  const left = start.left + from.left * ahead - end.left
  const right = end.right - start.right + from.right * ahead
  const motion = thumb.animate?.(
    { left: [`${left}px`, '0px'], right: [`${right}px`, '0px'] },
    { duration: 200, easing: 'ease-out' },
  )
  return { option, left, right, motion }
}

function SegmentedControlWithRef<T extends SegmentValue>(
  {
    options,
    value: valueProp,
    defaultValue,
    onChange,
    disabled = false,
    fit = false,
    name,
    className,
    classNames,
    colors,
    ...props
  }: SegmentedControlProps<T>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const generatedId = useId()
  const [innerValue, setInnerValue] = useState(defaultValue)
  const value = valueProp ?? innerValue
  const chosen = options.findIndex((option) => option.value === value)
  const thumbRef = useRef<HTMLDivElement>(null)
  const slideRef = useRef<Slide>(undefined)

  // Those of one width are a number of widths apart, which CSS can slide by itself
  useBrowserLayoutEffect(() => {
    const thumb = thumbRef.current
    const from = slideRef.current
    // It is before the options
    const option = fit && thumb?.parentElement?.children[chosen + 1]
    if (!thumb || !option) slideRef.current = undefined
    else
      slideRef.current = from
        ? slideTo(option, from, thumb)
        : { option, left: 0, right: 0 }
  }, [chosen, fit])

  return (
    <Box
      ref={ref}
      aria-disabled={disabled || undefined}
      bg="var(--segmentTrack, light-dark(#F4F4F6, #101015))"
      borderRadius="12px"
      boxSizing="border-box"
      className={className}
      display="grid"
      // Each is as wide as the widest of them, and at least 88px where there is room
      gridAutoColumns={
        fit ? 'max-content' : ['minmax(0, 1fr)', null, 'minmax(88px, 1fr)']
      }
      gridAutoFlow="column"
      isolation="isolate"
      p="4px"
      pos="relative"
      role="radiogroup"
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        // That of the theme belongs to its own `primary`
        primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
        segmentTrack: colors?.background,
        segmentText: colors?.text,
        segmentHover: colors?.hoverBackground,
        segmentThumb: colors?.selectedBackground,
        segmentLine: colors?.selectedBorder,
        segmentChosen: colors?.selectedText,
        segmentOff: colors?.disabledText,
      }}
      w={fit ? 'fit-content' : ['100%', null, 'fit-content']}
      {...props}
    >
      {chosen >= 0 && (
        // Behind the option that is chosen, which it slides to
        <Box
          ref={thumbRef}
          _motionReduce={{ transition: 'none' }}
          aria-hidden
          bg="var(--segmentThumb, var(--containerBackground, light-dark(#FFFFFF, #2A2A32)))"
          border="1px solid var(--segmentLine, var(--border, light-dark(#E6E6E9, #43434C)))"
          borderRadius="8px"
          bottom="4px"
          boxShadow="0 1px 2px light-dark(#1010151F, #00000080)"
          boxSizing="border-box"
          className={classNames?.thumb}
          // In the column of the option, whatever width that has
          gridColumn={fit && 'calc(var(--segment) + 1) / span 1'}
          left={fit ? '0' : '4px'}
          pos="absolute"
          right={fit && '0'}
          styleOrder={1}
          styleVars={{ segment: chosen, segments: options.length }}
          top="4px"
          transform={!fit && 'translateX(calc(var(--segment) * 100%))'}
          transition={!fit && 'transform 200ms ease-out'}
          w={!fit && 'calc((100% - 8px) / var(--segments))'}
        />
      )}
      {options.map(({ value: own, label, disabled: off }) => {
        const blocked = disabled || !!off
        return (
          <Box
            key={String(own)}
            as="label"
            display="flex"
            minW="0"
            pos="relative"
            styleOrder={1}
          >
            <Input
              checked={own === value}
              clipPath="inset(50%)"
              disabled={blocked}
              h="1px"
              m="0"
              name={name ?? generatedId}
              onChange={() => {
                setInnerValue(own)
                onChange?.(own)
              }}
              opacity="0"
              overflow="hidden"
              pos="absolute"
              styleOrder={1}
              type="radio"
              value={String(own)}
              w="1px"
            />
            <Box
              // A touch leaves hover behind
              _media={{
                '(hover: hover)': {
                  selectors: {
                    // Never lighter than the one that is chosen, whatever a theme has for what is pressed
                    'input:not(:checked, :disabled) + &:hover': {
                      bg: 'var(--segmentHover, light-dark(#E6E6E9, #1B1B21))',
                    },
                  },
                },
              }}
              _motionReduce={{ transition: 'none' }}
              alignItems="center"
              as="span"
              borderRadius="8px"
              boxSizing="border-box"
              className={classNames?.option}
              color="var(--segmentText, var(--caption, light-dark(#595963, #D4D4D9)))"
              cursor="pointer"
              display="flex"
              fontSize="14px"
              justifyContent="center"
              letterSpacing="-0.02em"
              lineHeight="20px"
              minH="32px"
              // Lines end between words, and within one that is too long for a line
              overflowWrap="anywhere"
              px="12px"
              py="6px"
              selectors={{
                'input:checked + &': {
                  color:
                    'var(--segmentChosen, var(--text, light-dark(#1B1B21, #FAFAFB)))',
                  fontWeight: 600,
                },
                // What a mouse is over, for a finger as well
                'input:not(:checked, :disabled) + &:active': {
                  bg: 'var(--segmentHover, light-dark(#E6E6E9, #1B1B21))',
                },
                // Keyboard focus on the radio, which is not seen
                'input:focus-visible + &': {
                  boxShadow:
                    'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                  // Shadows are not drawn in forced colors, where this one is
                  outline: '2px solid transparent',
                },
                'input:disabled + &': {
                  color:
                    'var(--segmentOff, var(--inputDisabledText, light-dark(#93939B, #595963)))',
                  cursor: 'not-allowed',
                },
                '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
              }}
              styleOrder={1}
              textAlign="center"
              transition="background-color 0.15s, color 0.15s"
              userSelect="none"
              w="100%"
              // A press that lasts selects text on iOS, and is then dropped
              WebkitUserSelect="none"
              wordBreak="keep-all"
            >
              {holdBoldWidth(label)}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

/** Options beside each other, of which the one that is chosen stands out. What it changes changes at once */
// forwardRef drops the type parameter, so the generic signature is restored
export const SegmentedControl = forwardRef(SegmentedControlWithRef) as <
  T extends SegmentValue,
>(
  props: SegmentedControlProps<T> & { ref?: Ref<HTMLDivElement> },
) => ReactElement
