'use client'
import { Box, Input, Text } from '@devup-ui/react'
import { forwardRef, useState } from 'react'

interface ToggleProps {
  defaultValue?: boolean | null
  value?: boolean | null
  onChange?: (value: boolean) => void
  disabled?: boolean
  /** `switch` has a thin bar under a larger knob */
  variant?: 'default' | 'switch'
  /** 28px by 16px, 36px by 20px or 50px by 28px, for text of 12px, 14px and 16px */
  size?: 'sm' | 'md' | 'lg'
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
    size = 'md',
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
        // 28px tall to press at least
        _before={{
          content: '""',
          inset: { sm: '-6px 0', md: '-4px 0', lg: '-2px 0' }[size],
          pos: 'absolute',
        }}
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
        fontSize={{ sm: '12px', md: '14px', lg: '16px' }[size]}
        letterSpacing={{ sm: '-0.01em', md: '-0.02em', lg: '-0.02em' }[size]}
        lineHeight={{ sm: '16px', md: '20px', lg: '24px' }[size]}
        onClick={() => !disabled && on !== resultValue && handleToggle(!on)}
        // Not a gap, which would take no press
        pl={on && '8px'}
        pos="relative"
        pr={!on && '8px'}
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
        styleVars={{ text: colors?.text, caption: colors?.caption }}
        userSelect="none"
        // Safari on iOS knows only the prefixed name
        WebkitUserSelect="none"
      >
        {text}
      </Text>
    )

  const toggle = (
    <Box
      ref={ref}
      // The ring goes around the knob of a thin bar as well
      _after={{
        borderRadius: '999px',
        content: '""',
        inset: '0',
        pointerEvents: 'none',
        pos: 'absolute',
      }}
      // 28px tall to press at least
      _before={{
        content: '""',
        inset: { sm: '-6px 0', md: '-4px 0', lg: '0' }[size],
        pos: 'absolute',
      }}
      // It is around the knob of a thin bar as well
      _focusVisible={{ outline: 'none' }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not([aria-disabled=true])': {
              color: resultValue
                ? 'var(--primaryHoverBg, var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))))'
                : 'var(--hoverBg, var(--inputIcon, light-dark(#75757F, #93939B)))',
            },
          },
        },
      }}
      aria-checked={resultValue}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      backgroundClip={isDefault ? 'border-box' : 'content-box'}
      // The line of the knob of a thin bar has the same color
      bg="currentColor"
      // That of a thin bar rounds it, and is around the room over and under it
      borderRadius={
        isDefault
          ? '999px'
          : { sm: '3px / 8px', md: '4px / 10px', lg: '6px / 14px' }[size]
      }
      boxSizing="border-box"
      className={className}
      color={
        resultValue
          ? 'var(--primary, #634AF8)'
          : 'var(--bg, var(--toggleBg, light-dark(#93939B, #595963)))'
      }
      cursor="pointer"
      data-group
      flexShrink="0"
      h={{ sm: '16px', md: '20px', lg: '28px' }[size]}
      onClick={() => !disabled && handleToggle(resultValue)}
      onKeyDown={(event) => {
        if (disabled || (event.key !== ' ' && event.key !== 'Enter')) return
        event.preventDefault()
        handleToggle(resultValue)
      }}
      position="relative"
      py={!isDefault && { sm: '5px', md: '6px', lg: '8px' }[size]}
      role="switch"
      selectors={{
        // What a mouse is over, for a finger as well
        '&:active:not([aria-disabled=true])': {
          color: resultValue
            ? 'var(--primaryHoverBg, var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848))))'
            : 'var(--hoverBg, var(--inputIcon, light-dark(#75757F, #93939B)))',
        },
        '&[aria-disabled=true]': {
          cursor: 'not-allowed',
          color: colors?.disabledBg && 'var(--disabledBg)',
          // With its labels, all of it is faded
          opacity: !hasLabels && 0.4,
        },
        '&:focus-visible::after': {
          outline:
            '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
          outlineOffset: '2px',
        },
      }}
      style={style}
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        // Those of the theme belong to its own `primary`
        primaryFocus: colors?.primary && 'initial',
        primaryHover: colors?.primary && 'initial',
        bg: colors?.bg,
        primaryHoverBg: colors?.primaryHoverBg,
        hoverBg: colors?.hoverBg,
        disabledBg: colors?.disabledBg,
      }}
      tabIndex={disabled ? -1 : 0}
      test-id="toggle-wrapper"
      transition="color 0.25s"
      w={{ sm: '28px', md: '36px', lg: '50px' }[size]}
    >
      <Box
        _groupActive={
          !disabled &&
          colors?.switchHoverOutline && {
            boxShadow: '0 0 0 4px var(--switchHoverOutline)',
          }
        }
        _media={{
          '(hover: hover)': {
            _groupHover: !disabled &&
              colors?.switchHoverOutline && {
                boxShadow: '0 0 0 4px var(--switchHoverOutline)',
              },
          },
        }}
        // That of a thin bar is not on its color, but has a line of it
        bg={isDefault && resultValue ? 'var(--onPrimary, #FFF)' : '#FFF'}
        border={!isDefault && '2px solid currentColor'}
        borderRadius="100%"
        boxSize={
          isDefault
            ? { sm: '12px', md: '16px', lg: '24px' }[size]
            : { sm: '16px', md: '20px', lg: '28px' }[size]
        }
        boxSizing="border-box"
        className={classNames?.toggle}
        filter={
          colors?.switchShadow && 'drop-shadow(0px 0px 3px var(--switchShadow))'
        }
        left={isDefault ? '2px' : '0'}
        pos="absolute"
        style={styles?.toggle}
        styleOrder={1}
        styleVars={{
          switchShadow: colors?.switchShadow,
          switchHoverOutline: colors?.switchHoverOutline,
        }}
        top={isDefault ? '2px' : '0'}
        // As far as there is room for in either, 2px in or over the ends
        transform={
          resultValue &&
          {
            sm: 'translateX(12px)',
            md: 'translateX(16px)',
            lg: 'translateX(22px)',
          }[size]
        }
        transition="transform 0.25s"
      />
    </Box>
  )

  return (
    <>
      {hasLabels ? (
        <Box
          alignItems="center"
          className={classNames?.container}
          display="inline-flex"
          opacity={disabled ? 0.4 : 1}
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
