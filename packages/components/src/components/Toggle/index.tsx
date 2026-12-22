'use client'
import { Box, Input } from '@devup-ui/react'
import { forwardRef, useState } from 'react'

interface ToggleProps {
  defaultValue?: boolean | null
  value?: boolean | null
  onChange?: (value: boolean) => void
  disabled?: boolean
  variant?: 'default' | 'switch'
  /** The name the value is submitted under in a form */
  name?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  className?: string
  style?: React.CSSProperties
  classNames?: {
    toggle?: string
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

  return (
    <>
      <Box
        ref={ref}
        _focusVisible={{
          outline: '2px solid var(--primary, light-dark(#674DC7, #8163E1))',
          outlineOffset: '2px',
        }}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            selectors: {
              '&:hover:not([aria-disabled=true]):not(:disabled)': {
                bg: resultValue
                  ? `var(--primaryHoverBg, light-dark(color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 100%, #000 15%), color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 100%, #FFF 15%)))`
                  : 'var(--hoverBg, var(--inputIcon, light-dark(#C3C2C8, #696A6F)))',
              },
            },
          },
        }}
        aria-checked={resultValue}
        aria-disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        bg={
          resultValue
            ? 'var(--primary, light-dark(#674DC7, #8163E1))'
            : 'var(--bg, var(--toggleBg, light-dark(#E4E4E4, #383838)))'
        }
        borderRadius="500px"
        boxSizing="border-box"
        className={className}
        cursor="pointer"
        data-group
        h={isDefault ? '28px' : '8px'}
        justifyContent={resultValue && 'flex-end'}
        onClick={() => !disabled && handleToggle(resultValue)}
        onKeyDown={(event) => {
          if (disabled || (event.key !== ' ' && event.key !== 'Enter')) return
          event.preventDefault()
          handleToggle(resultValue)
        }}
        p={isDefault && 1}
        position="relative"
        role="switch"
        selectors={{
          '&[aria-disabled=true]': {
            cursor: 'not-allowed',
            bg: 'var(--disabledBg, light-dark(#D6D7DE, #373737))',
          },
        }}
        style={style}
        styleVars={{
          primary: colors?.primary,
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
        <Box
          _media={{
            '(hover: hover)': {
              _groupHover: !isDefault &&
                !disabled && {
                  outline: '4px solid',
                  outlineColor: `var(--switchHoverOutline, light-dark(color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 20%, transparent), color-mix(in srgb, var(--primary, light-dark(#674DC7, #8163E1)) 50%, transparent)))`,
                },
            },
          }}
          backgroundColor="#fff"
          borderRadius="100%"
          boxSize="20px"
          className={classNames?.toggle}
          filter={
            !isDefault &&
            `drop-shadow(0px 0px 3px var(--switchShadow, rgba(0, 0, 0, 0.10)));`
          }
          outline="4px"
          pos="absolute"
          style={styles?.toggle}
          styleVars={{
            primary: colors?.primary,
            primaryHoverBg: colors?.primaryHoverBg,
            switchShadow: colors?.switchShadow,
            switchHoverOutline: colors?.switchHoverOutline,
          }}
          top={!isDefault && '-6px'}
          transform={
            resultValue &&
            (isDefault ? 'translateX(calc(100% + 2px))' : 'translateX(100%)')
          }
          transition=".25s"
        />
      </Box>
      <Input
        disabled={disabled}
        name={name}
        type="hidden"
        value={String(resultValue)}
      />
    </>
  )
})
