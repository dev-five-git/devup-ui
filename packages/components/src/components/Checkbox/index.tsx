'use client'

import { Box, css, Flex, Input, Text } from '@devup-ui/react'
import clsx from 'clsx'
import { ComponentProps, forwardRef, useId, useState } from 'react'

import { CheckIcon } from './CheckIcon'

interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'onChange'
> {
  children: React.ReactNode
  onChange?: (checked: boolean) => void
  colors?: {
    primary?: string
    border?: string
    text?: string
    inputBg?: string
    checkIcon?: string
  }
}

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
    inset: '-3.6px 0 -3.6px -18px',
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
    const isPlain = [children].flat().every(isText)

    const handleChange = (value: boolean) => {
      setInnerChecked(value)
      onChange?.(value)
    }

    return (
      // The box is beside the first line of a longer text
      <Flex alignItems="baseline">
        <label
          className={css({
            // A line of the text without a width, in the middle of the box as the box is of the first line
            _before: { content: '"\\200B"' },
            fontSize: isPlain ? ['14px', null, null, null, '15px'] : undefined,
            lineHeight: isPlain ? '1.2' : undefined,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '18px',
            height: '18px',
            flexShrink: 0,
            cursor: disabled ? 'not-allowed' : 'pointer',
          })}
          htmlFor={generateId}
        >
          <Input
            ref={ref}
            _active={
              !disabled && {
                bg: 'light-dark(color-mix(in srgb, var(--primary, #674DC7) 20%, #FFF 80%), color-mix(in srgb, var(--primary, #8163E1) 30%, #000 70%))',
              }
            }
            _checked={{
              bg: 'var(--primary, #634AF8)',
              border: 'none',
              _disabled: {
                bg: 'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))',
              },
            }}
            _disabled={{
              bg: 'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))',
            }}
            _focusVisible={{
              outline:
                '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            }}
            // A touch leaves hover behind
            _media={{
              '(hover: hover)': {
                selectors: {
                  '&:hover:not(:active, :checked, :disabled)': {
                    bg: 'var(--secondary, light-dark(#EEE9FF, #766EFF47))',
                    border:
                      '1px solid var(--primary, light-dark(#634AF8, #7B6CFE))',
                  },
                  '&:checked:hover:not(:disabled)': {
                    // That of the design with its `primary`, and one that goes with another
                    bg: 'var(--primaryHover, light-dark(hsl(from var(--primary, #674DC7) calc(h - 2) calc(s * 0.985) calc(l * 0.834)), hsl(from var(--primary, #8163E1) calc(h - 2) calc(s * 0.95) calc(l * 1.157))))',
                  },
                },
              },
            }}
            accentColor="var(--primary, #634AF8)"
            appearance="none"
            bg="var(--inputBg, light-dark(#FFFFFF, #1B1B21))"
            border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
            borderRadius="2px"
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
            pointerEvents="none"
            pos="absolute"
            styleOrder={1}
            styleVars={{
              primary: colors?.primary,
              border: colors?.border,
              inputBg: colors?.inputBg,
              // Those of the theme belong to its own `primary`
              primaryHover: colors?.primary && 'initial',
            }}
            top={0}
            type="checkbox"
            width="100%"
            zIndex={0}
            {...props}
          />
          {finalChecked && (
            <Box
              as={CheckIcon}
              opacity="1"
              pointerEvents="none"
              props={{
                color: disabled
                  ? 'var(--caption, light-dark(#595963, #D4D4D9))'
                  : 'var(--checkIcon, #FFF)',
              }}
              styleVars={{ checkIcon: colors?.checkIcon }}
              zIndex="1"
            />
          )}
        </label>

        <label
          className={clsx(
            css({
              cursor: disabled ? 'not-allowed' : 'pointer',
              // Lines end between words, and within one that is too long for a line
              overflowWrap: 'anywhere',
              // Not a gap, which would take no press
              pl: '8px',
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
                  ? 'var(--inputIcon, light-dark(#75757F, #93939B))'
                  : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
              }
              // Its lines are as tall as they are here, not as those of the page
              display="block"
              fontSize={['14px', null, null, null, '15px']}
              letterSpacing={['-0.02em', null, null, null, '-0.03em']}
              lineHeight="1.2"
              styleVars={{ text: colors?.text }}
              userSelect="none"
            >
              {children}
            </Text>
          ) : (
            children
          )}
        </label>
      </Flex>
    )
  },
)
