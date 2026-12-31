'use client'

import { Box, Center, css, Flex, Input, keyframes, Text } from '@devup-ui/react'
import { ComponentProps, forwardRef, useId, useRef, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { CheckAlone } from './CheckAlone'
import { CheckIcon } from './CheckIcon'

interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'onChange'
> {
  /** The label. Without it, name the checkbox with `aria-label` */
  children?: React.ReactNode
  /** Whether some of what it stands for is checked, as on one that checks all of a list. It shows a line until it is `false`, whatever `checked` is */
  indeterminate?: boolean
  onChange?: (checked: boolean) => void
  /** `check` is a check without a box, for one of many lines as the terms under an agreement to all */
  variant?: 'box' | 'check'
  colors?: {
    primary?: string
    border?: string
    text?: string
    inputBg?: string
    checkIcon?: string
  }
}

/** As its line closes in on the middle, and out again further than it was */
const bounceIn = keyframes({
  '0%': { transform: 'none' },
  '20%': { transform: 'scale(0.9)' },
  '55%': { transform: 'scale(1.12)' },
  '80%': { transform: 'scale(0.98)' },
  '100%': { transform: 'none' },
})
const bounceOut = keyframes({
  '0%': { transform: 'none' },
  '45%': { transform: 'scale(0.9)' },
  '80%': { transform: 'scale(1.04)' },
  '100%': { transform: 'none' },
})

/** Whether it is text, which has several parts where there is a value in it */
const isText = (child: React.ReactNode) =>
  child === null || typeof child !== 'object'

// Easier to press than a line of text is, over the box as well. In the layer of what a group has for it
const pressArea = css({
  isolation: 'isolate',
  pos: 'relative',
  styleOrder: 1,
  _before: {
    content: '""',
    inset: '-2px 0 -2px -20px',
    pos: 'absolute',
    // Under a link in the text
    zIndex: -1,
  },
})

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  function Checkbox(
    {
      children,
      disabled,
      checked,
      defaultChecked = false,
      indeterminate = false,
      variant = 'box',
      colors,
      onChange,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const generateId = props.id ?? generatedId
    const [innerChecked, setInnerChecked] = useState(defaultChecked)
    const finalChecked = checked ?? innerChecked
    const filled = finalChecked || indeterminate
    // It bounces as it is filled or emptied, and not when it is drawn first
    const [last, setLast] = useState({ filled, bounces: false })
    if (last.filled !== filled) setLast({ filled, bounces: true })
    const bare = children === undefined || children === null
    const isPlain = [children].flat().every(isText)
    const alone = variant === 'check'

    const inputRef = useRef<HTMLInputElement>(null)

    // There is no attribute for it
    const mark = () => {
      if (inputRef.current) inputRef.current.indeterminate = indeterminate
    }
    useBrowserLayoutEffect(mark, [indeterminate])

    const handleChange = (value: boolean) => {
      // A press takes it away
      mark()
      setInnerChecked(value)
      onChange?.(value)
    }

    return (
      // The box is beside the first line of a longer text
      <Flex alignItems="baseline">
        <Center
          _after={
            // As easy to press as one with a label
            bare && { content: '""', inset: '-12px', pos: 'absolute' }
          }
          _before={{
            // A line of the text without a width, in the middle of the box as the box is of the first line
            content: '"\\200B"',
          }}
          _motionSafe={{
            animationDuration: filled ? '0.3s' : '0.2s',
            animationName:
              last.bounces && !alone && (filled ? bounceIn : bounceOut),
            animationTimingFunction: 'ease-in-out',
          }}
          as="label"
          boxSize="20px"
          cursor={disabled ? 'not-allowed' : 'pointer'}
          flexShrink="0"
          fontSize={isPlain && '14px'}
          lineHeight={isPlain && '20px'}
          // It would bounce again where it is hidden and shown
          onAnimationEnd={() => setLast({ filled, bounces: false })}
          pos="relative"
          props={{ htmlFor: generateId }}
          styleOrder={1}
          styleVars={{
            primary: colors?.primary,
            onPrimary: colors?.primary && 'initial',
            primaryLine: colors?.primary && 'initial',
            checkBorder: colors?.border,
            checkIcon: colors?.checkIcon,
            inputBg: colors?.inputBg,
            // Those of the theme belong to its own `primary`
            primaryFocus: colors?.primary && 'initial',
            primaryHover: colors?.primary && 'initial',
          }}
        >
          <Input
            ref={mergeRefs(ref, inputRef)}
            _focusVisible={{
              bg:
                alone &&
                'var(--containerBackground, light-dark(#FFFFFF, #1B1B21))',
              boxShadow: alone
                ? 'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))'
                : !filled &&
                  'inset 0 0 0 0 var(--primary, #634AF8), inset 0 0 0 1.5px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // One that is filled hides a ring next to it
              outline:
                filled && !alone
                  ? '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))'
                  : '2px solid transparent',
              outlineOffset: filled && !alone ? '2px' : '-1px',
            }}
            // A touch leaves hover behind
            _media={{
              '(hover: hover)': {
                selectors: {
                  '&:hover:not(:checked, :indeterminate, :disabled, :focus-visible)':
                    {
                      bg:
                        !alone &&
                        'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                      boxShadow:
                        !alone &&
                        'inset 0 0 0 0 var(--primary, #634AF8), inset 0 0 0 1.5px var(--inputIcon, light-dark(#75757F, #93939B))',
                    },
                  '&:is(:checked, :indeterminate):hover:not(:disabled)': {
                    boxShadow:
                      !alone &&
                      'inset 0 0 0 24px var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))), inset 0 0 0 1.5px transparent',
                  },
                },
              },
            }}
            _motionSafe={{
              selectors: {
                // What is behind its line goes once it is covered
                '&:is(:checked, :indeterminate)': {
                  transition:
                    !alone &&
                    'background-color 0s 0.15s, box-shadow 0.15s linear',
                },
              },
              transition: !alone && 'box-shadow 0.15s linear',
            }}
            appearance="none"
            bg={
              alone
                ? 'transparent'
                : 'var(--inputBg, light-dark(#FFFFFF, #1B1B21))'
            }
            border="none"
            borderRadius="6px"
            // Not a border, which browsers draw 1px thick where it is 1.5px
            boxShadow={
              !alone &&
              'inset 0 0 0 0 var(--primary, #634AF8), inset 0 0 0 1.5px var(--checkBorder, var(--borderBold, light-dark(#93939B, #75757F)))'
            }
            boxSizing="border-box"
            checked={finalChecked}
            cursor={disabled ? 'not-allowed' : 'pointer'}
            disabled={disabled}
            display="block"
            height="100%"
            id={generateId}
            left={0}
            m="0"
            onChange={
              disabled ? undefined : (e) => handleChange(e.target.checked)
            }
            opacity={1}
            // Shadows are not drawn in forced colors, where this is the box
            outline="1px solid transparent"
            outlineOffset="-1px"
            pointerEvents="none"
            pos="absolute"
            selectors={{
              // What a mouse is over, for a finger as well
              '&:active:not(:checked, :indeterminate, :disabled, :focus-visible)':
                {
                  bg:
                    !alone &&
                    'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                  boxShadow:
                    !alone &&
                    'inset 0 0 0 0 var(--primary, #634AF8), inset 0 0 0 1.5px var(--inputIcon, light-dark(#75757F, #93939B))',
                },
              '&:is(:checked, :indeterminate):active:not(:disabled)': {
                boxShadow:
                  !alone &&
                  'inset 0 0 0 24px var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))), inset 0 0 0 1.5px transparent',
              },
              '&:disabled:not(:checked, :indeterminate)': {
                bg:
                  !alone &&
                  'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))',
                boxShadow:
                  !alone &&
                  'inset 0 0 0 0 var(--primary, #634AF8), inset 0 0 0 1.5px var(--border, light-dark(#E6E6E9, #43434C))',
              },
              // A line of the main color gets thicker over that of the box, and covers it at once. One line
              // that changes its color on the way is a muddy one. It fills the box by 10px, in 0.06s
              '&:is(:checked, :indeterminate)': {
                bg: !alone && 'transparent',
                boxShadow:
                  !alone &&
                  'inset 0 0 0 24px var(--primary, #634AF8), inset 0 0 0 1.5px transparent',
              },
              '&:is(:checked, :indeterminate):disabled': {
                boxShadow:
                  !alone &&
                  'inset 0 0 0 24px var(--toggleBg, light-dark(#93939B, #595963)), inset 0 0 0 1.5px transparent',
              },
            }}
            styleOrder={1}
            top={0}
            type="checkbox"
            width="100%"
            zIndex={0}
            {...props}
          />
          <Center
            _media={{
              '(hover: hover)': {
                selectors: {
                  'input:hover:not(:disabled) + &': {
                    color:
                      alone &&
                      (filled
                        ? 'var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848)))'
                        : 'var(--inputIcon, light-dark(#75757F, #93939B))'),
                  },
                },
              },
            }}
            as="span"
            boxSize="20px"
            color={
              alone
                ? filled
                  ? disabled
                    ? 'var(--toggleBg, light-dark(#93939B, #595963))'
                    : 'var(--primaryLine, var(--primary, #634AF8))'
                  : disabled
                    ? 'var(--border, light-dark(#D4D4D9, #595963))'
                    : 'var(--checkBorder, var(--borderBold, light-dark(#93939B, #75757F)))'
                : disabled
                  ? 'var(--checkIcon, #FFF)'
                  : 'var(--checkIcon, var(--onPrimary, #FFF))'
            }
            pointerEvents="none"
            pos="relative"
            selectors={{
              'input:active:not(:disabled) + &': {
                color:
                  alone &&
                  (filled
                    ? 'var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848)))'
                    : 'var(--inputIcon, light-dark(#75757F, #93939B))'),
              },
            }}
            styleOrder={1}
            zIndex="1"
          >
            {alone ? (
              <CheckAlone
                disabled={disabled}
                filled={filled}
                mixed={indeterminate}
              />
            ) : (
              // Both of them, for the one that goes to be seen until it is gone
              [false, true].map((mixed) => {
                const shown = filled && mixed === indeterminate
                return (
                  <Box
                    key={String(mixed)}
                    _motionSafe={{
                      transition: shown
                        ? // Larger than it is for a moment, once the box is filled or the other one is smaller
                          'transform 0.25s cubic-bezier(0.34, 1.8, 0.64, 1) 0.05s'
                        : 'transform 0.08s ease-in',
                    }}
                    as="span"
                    boxSize="20px"
                    left="0"
                    pos="absolute"
                    styleOrder={1}
                    top="0"
                    transform={shown ? 'none' : 'scale(0)'}
                  >
                    <CheckIcon alone={false} mixed={mixed} />
                  </Box>
                )
              })
            )}
          </Center>
        </Center>

        {!bare && (
          <label
            className={clsx(
              css({
                cursor: disabled ? 'not-allowed' : 'pointer',
                // Lines end between words, and within one that is too long for a line
                overflowWrap: 'anywhere',
                // Not a gap, which would take no press
                pl: '8px',
                selectors: { '&:lang(ja)': { wordBreak: 'normal' } },
                wordBreak: 'keep-all',
              }),
              pressArea,
            )}
            htmlFor={generateId}
          >
            {isPlain ? (
              <Text
                color={
                  disabled
                    ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                    : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                }
                // Its lines are as tall as they are here, not as those of the page
                display="block"
                fontSize="14px"
                letterSpacing="-0.02em"
                lineHeight="20px"
                selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                styleVars={{ text: colors?.text }}
                userSelect="none"
                // Safari on iOS knows only the prefixed name
                WebkitUserSelect="none"
              >
                {children}
              </Text>
            ) : (
              children
            )}
          </label>
        )}
      </Flex>
    )
  },
)
