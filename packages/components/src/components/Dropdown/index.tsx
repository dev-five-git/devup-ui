'use client'

import { Box, Button, css, keyframes } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { IconChevronDown } from '../../utils/icons'
import { useLeaving } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { usePopupPlace } from '../../utils/usePopupPlace'
import { type DropdownOption, labelOf, useListbox } from './useListbox'

export type { DropdownOption } from './useListbox'

// Cut at the field, with room for the shadow of the list on the other sides
const unfoldDown = keyframes({
  from: { clipPath: 'inset(0 -8px 100%)' },
  to: { clipPath: 'inset(0 -8px -8px)' },
})
const foldDown = keyframes({
  from: { clipPath: 'inset(0 -8px -8px)' },
  to: { clipPath: 'inset(0 -8px 100%)' },
})
const unfoldUp = keyframes({
  from: { clipPath: 'inset(100% -8px 0)' },
  to: { clipPath: 'inset(-8px -8px 0)' },
})
const foldUp = keyframes({
  from: { clipPath: 'inset(-8px -8px 0)' },
  to: { clipPath: 'inset(100% -8px 0)' },
})
/** Milliseconds a closed list takes to go */
const LEAVE = 150
/** The tallest a list gets where options are 44px high, on a narrow screen: five and a half of them, so that it shows there are more */
const MAX_HEIGHT = 249
/** The same for the options of a compact dropdown: 40px high and 4px apart */
const COMPACT_MAX_HEIGHT = 246
/** Pixels between a compact field and its list */
const COMPACT_GAP = 4

export interface DropdownProps extends Omit<
  ComponentProps<'button'>,
  'children' | 'defaultValue' | 'onChange' | 'role' | 'type' | 'value'
> {
  options: DropdownOption[]
  /** The value of the option chosen, for a controlled dropdown */
  value?: string
  /** The value chosen at first, for an uncontrolled dropdown */
  defaultValue?: string
  /** Called with the value of the option the user chooses */
  onChange?: (value: string) => void
  /** Shows while nothing is chosen */
  placeholder?: string
  /** Whether a form around it asks for a choice before it is sent */
  required?: boolean
  error?: boolean
  errorMessage?: string
  /** Whether it is small, for a value as short as a number, with its list apart from it */
  compact?: boolean
  /** Pixels, or a CSS width such as "100%". 200 pixels without it, or 60 where it is compact, and no wider than what it is in */
  width?: number | string
  /** Pixels, 40 when left out */
  height?: number
  classNames?: {
    container?: string
    list?: string
    option?: string
    errorMessage?: string
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    primaryBackground?: string
    primaryFocus?: string
    error?: string
    text?: string
    border?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    inputPlaceholder?: string
  }
}

/** A field for one of many options, which unfold under it */
export const Dropdown = forwardRef<HTMLButtonElement, DropdownProps>(
  function Dropdown(
    {
      options,
      value: valueProp,
      defaultValue = '',
      onChange,
      placeholder,
      required,
      name,
      form,
      disabled,
      error = false,
      errorMessage,
      compact = false,
      width = compact ? 60 : 200,
      height = 40,
      id: idProp,
      className,
      classNames,
      colors,
      onBlur,
      onClick,
      onKeyDown,
      onKeyUp,
      'aria-describedby': describedBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const id = idProp ?? generatedId
    const [innerValue, setInnerValue] = useState(defaultValue)
    const value = valueProp ?? innerValue
    const buttonRef = useRef<HTMLButtonElement>(null)
    const selectRef = useRef<HTMLSelectElement>(null)
    const listRef = useRef<HTMLUListElement>(null)
    const maxHeight = compact ? COMPACT_MAX_HEIGHT : MAX_HEIGHT
    const gap = compact ? COMPACT_GAP : 0

    const change = (next: string) => {
      setInnerValue(next)
      onChange?.(next)
    }
    const list = useListbox(options, value, change)
    // Closed for good, not until it is enabled again
    if (disabled && list.open) list.close()
    const open = list.open && !disabled
    const leaving = useLeaving(open, LEAVE)
    const chosen = options.find((option) => option.value === value)
    const showsError = error && !!errorMessage
    const optionId = (index: number) => `${id}-option-${index}`

    const place = usePopupPlace({
      open,
      fieldRef: buttonRef,
      popupRef: listRef,
      gap,
      maxHeight,
      atEnd: compact,
      onLost: list.close,
    })

    // The option it opened at, until another one is moved to
    const openedAtRef = useRef<number>(undefined)
    const byPointerRef = useRef(false)
    const listHeight = Math.min(place.room, maxHeight)
    // Scrolls the list alone: `scrollIntoView` would scroll the page too
    useBrowserLayoutEffect(() => {
      const element = listRef.current
      const option = element?.children[list.active] as HTMLElement | undefined
      const byPointer = byPointerRef.current
      byPointerRef.current = false
      if (!open) openedAtRef.current = undefined
      if (!open || !element || !option) return

      openedAtRef.current ??= list.active
      const half = option.offsetHeight / 2
      if (openedAtRef.current === list.active) {
        // In the middle but for a quarter of an option, which is what it takes to
        // read half of the one cut off below
        element.scrollTop =
          option.offsetTop + half * 1.5 - element.clientHeight / 2
        return
      }
      openedAtRef.current = Number.NaN
      // What the mouse is on would move away from it
      if (byPointer) return
      // Half of the next option shows as well
      const top = option.offsetTop - half
      const bottom = option.offsetTop + option.offsetHeight + half
      if (top < element.scrollTop) element.scrollTop = top
      else if (bottom > element.scrollTop + element.clientHeight)
        element.scrollTop = bottom - element.clientHeight
    }, [open, list.active, listHeight])

    // A form that is reset puts its own fields back, and this one with them
    const valueRef = useRef(value)
    valueRef.current = value
    useEffect(() => {
      const owner = selectRef.current?.form
      let timer: ReturnType<typeof setTimeout> | undefined
      const reset = () => {
        setInnerValue(defaultValue)
        // The form does so once its listeners have run
        timer = setTimeout(() => {
          if (selectRef.current) selectRef.current.value = valueRef.current
        })
      }
      owner?.addEventListener('reset', reset)
      return () => {
        clearTimeout(timer)
        owner?.removeEventListener('reset', reset)
      }
    }, [defaultValue, form])

    return (
      <Box
        className={classNames?.container}
        display="inline-flex"
        flexDirection="column"
        maxW="100%"
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          primaryBackground: colors?.primaryBackground,
          primaryFocus: colors?.primaryFocus,
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          inputPlaceholder: colors?.inputPlaceholder,
          dropdownWidth: typeof width === 'number' ? `${width}px` : width,
          dropdownHeight: `${height}px`,
        }}
        w="var(--dropdownWidth)"
      >
        <Box pos="relative" styleOrder={1}>
          {/* Sends the value with a form, asks for one that is missing and takes one the browser fills in */}
          <select
            ref={selectRef}
            aria-hidden
            className={css({
              border: 'none',
              boxSize: '100%',
              inset: '0',
              opacity: 0,
              p: '0',
              pointerEvents: 'none',
              pos: 'absolute',
            })}
            disabled={disabled}
            form={form}
            name={name}
            onChange={(event) => change(event.target.value)}
            onFocus={() => buttonRef.current?.focus()}
            required={required}
            tabIndex={-1}
            value={value}
          >
            <option value="" />
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {labelOf(option)}
              </option>
            ))}
          </select>
          <Button
            {...props}
            ref={mergeRefs(ref, buttonRef)}
            _focusVisible={{
              // Open, the line around the field and its list shows where focus is
              outline: open
                ? 'none'
                : '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            }}
            _media={{
              '(hover: hover)': {
                _hover: !disabled &&
                  !error && {
                    borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
                  },
              },
            }}
            alignItems="center"
            aria-activedescendant={
              open && list.active >= 0 ? optionId(list.active) : undefined
            }
            aria-controls={open ? `${id}-list` : undefined}
            aria-describedby={joinIds(describedBy, showsError && `${id}-error`)}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-invalid={error || undefined}
            aria-required={required || undefined}
            bg={
              disabled
                ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32)))'
                : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
            }
            border="1px solid"
            borderColor={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : open
                  ? 'var(--primary, light-dark(#634AF8, #7B6CFE))'
                  : 'var(--border, light-dark(#E6E6E9, #43434C))'
            }
            borderRadius={
              open && !compact
                ? place.up
                  ? '0 0 8px 8px'
                  : '8px 8px 0 0'
                : '8px'
            }
            className={clsx(pageFont, className)}
            color={
              disabled
                ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                : chosen
                  ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                  : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
            }
            cursor={disabled ? 'not-allowed' : 'pointer'}
            disabled={disabled}
            display="flex"
            fontSize={
              chosen || compact ? '14px' : ['13px', null, null, null, '14px']
            }
            fontWeight="400"
            gap="10px"
            h="var(--dropdownHeight)"
            id={id}
            justifyContent="space-between"
            letterSpacing="-0.02em"
            lineHeight="1.2"
            onBlur={(event) => {
              onBlur?.(event)
              list.close()
            }}
            onClick={(event) => {
              onClick?.(event)
              if (event.defaultPrevented) return
              // Safari does not focus a button that is pressed
              event.currentTarget.focus()
              if (open) list.close()
              else list.show()
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event)
              if (!event.defaultPrevented) list.onKeyDown(event)
            }}
            onKeyUp={(event) => {
              onKeyUp?.(event)
              // Firefox presses the button here, whatever the key did when it went down
              if (event.key === ' ') event.preventDefault()
            }}
            pl={compact ? '9px' : '11px'}
            pos="relative"
            pr={compact ? '3px' : '11px'}
            py="0"
            role="combobox"
            styleOrder={1}
            textAlign="left"
            type="button"
            w="100%"
          >
            <Box
              as="span"
              minW="0"
              overflow="hidden"
              styleOrder={1}
              textOverflow="ellipsis"
              whiteSpace="nowrap"
            >
              {chosen ? labelOf(chosen) : placeholder}
            </Box>
            <Box
              _motionReduce={{ transition: 'none' }}
              as="span"
              color={
                disabled
                  ? 'inherit'
                  : compact
                    ? 'var(--caption, light-dark(#595963, #D4D4D9))'
                    : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
              }
              display="flex"
              flexShrink="0"
              styleOrder={1}
              transform={open ? 'rotate(180deg)' : 'none'}
              transition={
                open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
              }
            >
              <IconChevronDown />
            </Box>
          </Button>
          {(open || leaving) && (
            <Box
              ref={listRef}
              _motionReduce={{ animation: 'none' }}
              animation={
                place.up
                  ? leaving
                    ? `${foldUp} 150ms ease-in forwards`
                    : `${unfoldUp} 200ms ease-out`
                  : leaving
                    ? `${foldDown} 150ms ease-in forwards`
                    : `${unfoldDown} 200ms ease-out`
              }
              aria-labelledby={id}
              as="ul"
              bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
              border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
              borderRadius={
                compact ? '8px' : place.up ? '8px 8px 0 0' : '0 0 8px 8px'
              }
              // Next to the line around the field
              borderWidth={
                compact ? '1px' : place.up ? '1px 1px 0' : '0 1px 1px'
              }
              bottom={place.up ? 'calc(100% + var(--dropdownGap))' : 'auto'}
              boxShadow="0 2px 4px light-dark(#0000001A, #FFFFFF1A)"
              className={classNames?.list}
              data-side={place.up ? 'top' : 'bottom'}
              id={`${id}-list`}
              left={compact ? 'auto' : '0'}
              listStyle="none"
              m="0"
              maxH={
                compact
                  ? 'min(246px, var(--dropdownRoom))'
                  : [
                      'min(249px, var(--dropdownRoom))',
                      null,
                      null,
                      null,
                      'min(227px, var(--dropdownRoom))',
                    ]
              }
              minW={compact ? 'max(100%, 70px)' : 'auto'}
              // Focus stays on the field
              onMouseDown={(event) => event.preventDefault()}
              overflowY="auto"
              overscrollBehavior="contain"
              p={compact ? '3px' : place.up ? '7px 7px 6px' : '6px 7px 7px'}
              pointerEvents={leaving ? 'none' : 'auto'}
              pos="absolute"
              // The list may be wider than the field, which tends to be at the end of a row
              right={compact ? '0' : 'auto'}
              role="listbox"
              style={
                place.field && {
                  position: 'fixed',
                  ...(compact
                    ? {
                        left: 'auto',
                        right:
                          document.documentElement.clientWidth -
                          place.field.right,
                        minWidth: Math.max(place.field.width, 70),
                      }
                    : {
                        left: place.field.left,
                        right: 'auto',
                        width: place.field.width,
                      }),
                  ...(place.up
                    ? {
                        top: 'auto',
                        bottom:
                          document.documentElement.clientHeight -
                          place.field.top +
                          gap,
                      }
                    : { top: place.field.bottom + gap, bottom: 'auto' }),
                }
              }
              styleOrder={1}
              styleVars={{
                dropdownGap: `${gap}px`,
                dropdownRoom: `${place.room}px`,
              }}
              top={place.up ? 'auto' : 'calc(100% + var(--dropdownGap))'}
              w={compact ? 'max-content' : '100%'}
              zIndex={1}
            >
              {options.map((option, index) => (
                <Box
                  key={option.value}
                  alignItems="center"
                  aria-disabled={option.disabled || undefined}
                  aria-selected={option.value === value}
                  as="li"
                  bg={
                    index === list.active
                      ? 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
                      : 'transparent'
                  }
                  borderRadius="8px"
                  className={classNames?.option}
                  color={
                    option.disabled
                      ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                      : option.value === value
                        ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                        : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                  }
                  cursor={option.disabled ? 'not-allowed' : 'pointer'}
                  data-active={index === list.active || undefined}
                  display="flex"
                  fontSize="14px"
                  fontWeight={option.value === value ? 700 : 400}
                  id={optionId(index)}
                  letterSpacing="-0.02em"
                  lineHeight="1.2"
                  minH={compact ? '40px' : ['44px', null, null, null, '40px']}
                  mt={compact && index > 0 ? '4px' : '0'}
                  onClick={() => list.choose(index)}
                  onPointerMove={(event) => {
                    // A finger does not hover, and a list that scrolls under a mouse is not a move of it
                    if (event.pointerType === 'touch' || option.disabled) return
                    if (!event.movementX && !event.movementY) return
                    if (index === list.active) return
                    byPointerRef.current = true
                    list.setActive(index)
                  }}
                  overflowWrap="anywhere"
                  p={compact ? '8px' : '8px 10px'}
                  role="option"
                  styleOrder={1}
                >
                  {labelOf(option)}
                </Box>
              ))}
            </Box>
          )}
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
