'use client'
import { Box, Center, Input, Text } from '@devup-ui/react'
import { forwardRef, useState } from 'react'

interface ToggleProps {
  defaultValue?: boolean | null
  value?: boolean | null
  onChange?: (value: boolean) => void
  disabled?: boolean
  variant?: 'default' | 'switch'
  /** What it is off and on, on its left and its right, as "OFF" and "ON" */
  labels?: { off?: React.ReactNode; on?: React.ReactNode }
  /** The name the value is submitted under in a form */
  name?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  className?: string
  style?: React.CSSProperties
  classNames?: {
    toggle?: string
    /** Around it and its labels */
    container?: string
    label?: string
  }
  styles?: {
    toggle?: React.CSSProperties
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    bg?: string
    hoverBg?: string
    primaryHoverBg?: string
    disabledBg?: string
    switchHoverOutline?: string
    switchShadow?: string
    text?: string
    caption?: string
  }
}

/** The ref is the switch element, the one with `role="switch"` */
export const Toggle = forwardRef<HTMLDivElement, ToggleProps>(function Toggle(
  {
    defaultValue = null,
    value = null,
    onChange,
    disabled,
    className,
    style,
    variant = 'default',
    colors,
    classNames,
    styles,
    labels,
    name,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  },
  ref,
) {
  const [innerValue, setInnerValue] = useState<boolean>(
    value ?? defaultValue ?? false,
  )

  const resultValue = value ?? innerValue

  function handleToggle(value: boolean) {
    onChange?.(!value)
    setInnerValue((prev) => !prev)
  }

  const isDefault = variant === 'default'
  const hasLabels = labels?.off !== undefined || labels?.on !== undefined

  const label = (text: React.ReactNode, on: boolean) =>
    text !== undefined && (
      <Text
        // As tall to press as the bar of a switch with it is
        _before={
          !isDefault && { content: '""', inset: '-4px 0', pos: 'absolute' }
        }
        alignItems="center"
        alignSelf="stretch"
        // The switch says whether it is on
        aria-hidden
        className={classNames?.label}
        color={
          on === resultValue
            ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
            : 'var(--caption, light-dark(#595963, #D4D4D9))'
        }
        cursor={disabled ? 'not-allowed' : 'pointer'}
        display="flex"
        fontSize={['14px', null, null, null, '15px']}
        letterSpacing={['-0.02em', null, null, null, '-0.03em']}
        lineHeight="1.2"
        onClick={() => !disabled && on !== resultValue && handleToggle(!on)}
        // Not a gap, which would take no press
        pl={on && '8px'}
        pos="relative"
        pr={!on && '8px'}
        styleOrder={1}
        styleVars={{ text: colors?.text, caption: colors?.caption }}
        userSelect="none"
      >
        {text}
      </Text>
    )

  const toggle = (
    <Box
      ref={ref}
      // The ring of a switch goes around its knob as well as its bar
      _after={
        !isDefault && {
          borderRadius: '10px',
          content: '""',
          inset: '0',
          pointerEvents: 'none',
          pos: 'absolute',
        }
      }
      // Taller to press than the bar of a switch is
      _before={
        !isDefault && { content: '""', inset: '-4px 0', pos: 'absolute' }
      }
      _focusVisible={{
        outline: isDefault
          ? '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))'
          : 'none',
        outlineOffset: '2px',
      }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not([aria-disabled=true]):not(:disabled)': {
              // That of the design with its `primary`, and one that goes with another
              bg: resultValue
                ? 'var(--primaryHoverBg, var(--primaryHover, light-dark(hsl(from var(--primary, #674DC7) calc(h - 2) calc(s * 0.985) calc(l * 0.834)), hsl(from var(--primary, #8163E1) calc(h - 2) calc(s * 0.95) calc(l * 1.157)))))'
                : 'var(--hoverBg, var(--inputIcon, light-dark(#75757F, #93939B)))',
              // Another background starts over with its clip
              backgroundClip: isDefault ? 'border-box' : 'content-box',
            },
          },
        },
      }}
      aria-checked={resultValue}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      backgroundClip={isDefault ? 'border-box' : 'content-box'}
      bg={
        resultValue
          ? 'var(--primary, #634AF8)'
          : 'var(--bg, var(--toggleBg, light-dark(#93939B, #595963)))'
      }
      // That of a switch rounds its bar, which is 6px inside of it
      borderRadius={isDefault ? '500px' : '4px / 10px'}
      boxSizing="border-box"
      className={className}
      cursor="pointer"
      data-group
      flexShrink="0"
      h={isDefault ? '28px' : '20px'}
      onClick={() => !disabled && handleToggle(resultValue)}
      onKeyDown={(event) => {
        if (disabled || (event.key !== ' ' && event.key !== 'Enter')) return
        event.preventDefault()
        handleToggle(resultValue)
      }}
      p={isDefault ? '4px' : '6px 0'}
      position="relative"
      role="switch"
      selectors={{
        '&[aria-disabled=true]': {
          cursor: 'not-allowed',
          bg: colors?.disabledBg && 'var(--disabledBg)',
          backgroundClip: isDefault ? 'border-box' : 'content-box',
          // With its labels, all of it is faded
          opacity: !hasLabels && 0.5,
        },
        '&:focus-visible::after': !isDefault && {
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          outlineOffset: '2px',
        },
      }}
      style={style}
      styleVars={{
        primary: colors?.primary,
        primaryText: colors?.primaryText ?? colors?.primary,
        // That of the theme belongs to its own `primary`
        primaryHover: colors?.primary && 'initial',
        bg: colors?.bg,
        primaryHoverBg: colors?.primaryHoverBg,
        hoverBg: colors?.hoverBg,
        disabledBg: colors?.disabledBg,
      }}
      tabIndex={disabled ? -1 : 0}
      test-id="toggle-wrapper"
      transition=".25s"
      w={isDefault ? '50px' : '40px'}
    >
      <Center
        _media={{
          '(hover: hover)': {
            _groupHover: !isDefault &&
              !disabled && {
                // A line of 1px of its own color makes it 22px large
                boxShadow:
                  '0 0 0 1px #FFF, 0 0 0 5px var(--switchHoverOutline, light-dark(color-mix(in srgb, var(--primary, #634AF8) 20%, transparent), color-mix(in srgb, var(--primary, #634AF8) 50%, transparent)))',
              },
          },
        }}
        backgroundColor="#fff"
        borderRadius="100%"
        boxSize="20px"
        className={classNames?.toggle}
        color="var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))"
        filter={
          !isDefault &&
          `drop-shadow(0px 0px 3px var(--switchShadow, rgba(0, 0, 0, 0.10)));`
        }
        pos="absolute"
        style={styles?.toggle}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          switchShadow: colors?.switchShadow,
          switchHoverOutline: colors?.switchHoverOutline,
        }}
        top={!isDefault && '0'}
        transform={
          resultValue &&
          (isDefault ? 'translateX(calc(100% + 2px))' : 'translateX(100%)')
        }
        transition=".25s"
      >
        {isDefault && resultValue && !hasLabels && (
          <svg
            aria-hidden
            fill="none"
            height="7"
            viewBox="0 0 10 7"
            width="10"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M1 3.4L3.7 6L9 1"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        )}
      </Center>
    </Box>
  )

  return (
    <>
      {hasLabels ? (
        <Box
          alignItems="center"
          className={classNames?.container}
          display="inline-flex"
          opacity={disabled ? 0.5 : 1}
          styleOrder={1}
        >
          {label(labels.off, false)}
          {toggle}
          {label(labels.on, true)}
        </Box>
      ) : (
        toggle
      )}
      <Input
        disabled={disabled}
        name={name}
        type="hidden"
        value={String(resultValue)}
      />
    </>
  )
})
