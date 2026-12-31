'use client'

import { Box, Button, css, keyframes } from '@devup-ui/react'
import {
  type ComponentProps,
  type FocusEvent,
  forwardRef,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { IconCheck, IconChevronDown } from '../../utils/icons'
import { useLeaving } from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { popupScrollbar, useScrollbar } from '../../utils/scrollbar'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { usePopupPlace } from '../../utils/usePopupPlace'
import { DropdownSearch } from './DropdownSearch'
import { type DropdownOption, labelOf, useListbox } from './useListbox'
import { useSearchFocus } from './useSearchFocus'

export type { DropdownOption } from './useListbox'

// With room for the shadow of the list
const unfoldDown = keyframes({
  from: { clipPath: 'inset(0 -32px 100%)' },
  to: { clipPath: 'inset(-32px)' },
})
const foldDown = keyframes({
  from: { clipPath: 'inset(-32px)' },
  to: { clipPath: 'inset(0 -32px 100%)' },
})
const unfoldUp = keyframes({
  from: { clipPath: 'inset(100% -32px 0)' },
  to: { clipPath: 'inset(-32px)' },
})
const foldUp = keyframes({
  from: { clipPath: 'inset(-32px)' },
  to: { clipPath: 'inset(100% -32px 0)' },
})
/** Milliseconds a closed list takes to go */
const LEAVE = 150
/** The tallest a list gets, with options of 48px for fingers: five and a half of them, so that it shows there are more */
const MAX_HEIGHT = 269
/** As that, with a field of 48px to search in above them */
const MAX_SEARCH_HEIGHT = 316
/** The narrowest a list gets that has one */
const MIN_SEARCH_WIDTH = 200
/** Pixels between the field and its list */
const GAP = 4

const LABELS = {
  clear: 'Clear',
  empty: 'No options found',
  results: (count: number) => `${count} ${count === 1 ? 'option' : 'options'}`,
  search: 'Search',
}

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
  /** Whether the list has a field to search in, for one with many options */
  searchable?: boolean
  /** The texts of a search. `results` is read to those who do not see how many options are left */
  labels?: {
    search?: string
    clear?: string
    empty?: string
    results?: (count: number) => string
  }
  /** Whether it is small, for a value as short as a number */
  compact?: boolean
  /** Pixels, or a CSS width such as "100%". 200 pixels without it, or 88 where it is compact, and no wider than what it is in */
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

/** Whether a key is one that a search starts with */
const isLetter = ({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) =>
  /^\S$/.test(key) && !altKey && !ctrlKey && !metaKey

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
      searchable = false,
      labels: labelsProp,
      compact = false,
      width = compact ? 88 : 200,
      height = 40,
      id: idProp,
      className,
      classNames,
      colors,
      onBlur,
      onClick,
      onKeyDown,
      onKeyUp,
      onMouseDown,
      onPointerDown,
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
    const rootRef = useRef<HTMLDivElement>(null)
    const popupRef = useRef<HTMLElement>(null)
    // The popup itself, where there is nothing else in it
    const listRef = useRef<HTMLElement>(null)
    const scrollbarRef = useScrollbar()

    const change = (next: string) => {
      setInnerValue(next)
      onChange?.(next)
    }
    const labels = { ...LABELS, ...labelsProp }
    const list = useListbox(options, value, change, searchable)
    // Closed for good, not until it is enabled again
    if (disabled && list.open) list.close()
    const open = list.open && !disabled
    const leaving = useLeaving(open, LEAVE)
    const chosen = options.find((option) => option.value === value)
    const showsError = error && !!errorMessage
    const optionId = (index: number) => `${id}-option-${index}`

    const atEnd = compact && !searchable
    const place = usePopupPlace({
      open,
      fieldRef: buttonRef,
      popupRef,
      scrollerRef: searchable ? listRef : undefined,
      gap: GAP,
      maxHeight: searchable ? MAX_SEARCH_HEIGHT : MAX_HEIGHT,
      atEnd,
      onLost: list.close,
    })
    const search = useSearchFocus({
      enabled: searchable,
      open,
      close: list.close,
      rootRef,
      buttonRef,
    })

    // What is typed is as large as what is chosen, whatever size a class name gives that
    useBrowserLayoutEffect(() => {
      if (!searchable || !open || !buttonRef.current) return
      popupRef.current?.style.setProperty(
        '--dropdownText',
        getComputedStyle(buttonRef.current).fontSize,
      )
    }, [open, searchable])

    // The option it opened at, until another one is moved to
    const openedAtRef = useRef<number>(undefined)
    const byPointerRef = useRef(false)
    const listHeight = Math.min(place.room, MAX_SEARCH_HEIGHT)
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
    }, [open, list.active, list.query, listHeight])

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

    const items = list.options.map((option, index) => (
      <Box
        key={option.value}
        _active={
          !option.disabled &&
          option.value !== value && {
            bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
          }
        }
        _media={{ '(pointer: coarse)': { minH: '48px' } }}
        alignItems="center"
        aria-disabled={option.disabled || undefined}
        aria-selected={option.value === value}
        as="li"
        bg={
          option.value === value
            ? 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
            : index === list.active
              ? 'var(--containerHover, light-dark(#F4F4F6, #43434C))'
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
        fontWeight={option.value === value ? 600 : 400}
        gap="8px"
        id={optionId(index)}
        letterSpacing="-0.02em"
        lineHeight="20px"
        minH="40px"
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
        p="10px 8px"
        role="option"
        selectors={{
          '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
        }}
        styleOrder={1}
        userSelect="none"
        // A press that lasts selects text on iOS, and is then dropped
        WebkitUserSelect="none"
        wordBreak="keep-all"
      >
        <Box as="span" flex="1" minW="0" styleOrder={1}>
          {labelOf(option)}
        </Box>
        {option.value === value && (
          <IconCheck
            className={css({
              color: option.disabled
                ? 'inherit'
                : 'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))',
            })}
          />
        )}
      </Box>
    ))

    return (
      <Box
        ref={rootRef}
        className={classNames?.container}
        display="inline-flex"
        flexDirection="column"
        maxW="100%"
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          primaryBackground: colors?.primaryBackground,
          // Those of the theme belong to its own `primary`
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          // A color of its own is that of the list as well, which has another one without it
          listBackground: colors?.inputBackground,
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
              borderColor: error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
              boxShadow: error
                ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
                : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // Shadows are not drawn in forced colors, where this one is
              outline: '2px solid transparent',
            }}
            // A touch leaves hover behind
            _media={{
              '(hover: hover)': {
                selectors: {
                  '&:hover:not(:focus-visible)': !disabled &&
                    !error &&
                    !open && {
                      borderColor:
                        'var(--borderBold, light-dark(#93939B, #75757F))',
                    },
                },
              },
            }}
            _motionReduce={{ transition: 'none' }}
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
                  ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))'
                  : disabled
                    ? 'var(--border, light-dark(#E6E6E9, #43434C))'
                    : 'var(--border, light-dark(#D4D4D9, #595963))'
            }
            borderRadius="8px"
            boxShadow={
              open &&
              (error
                ? '0 0 0 3px light-dark(color-mix(in srgb, var(--error, #DB0F50) 20%, transparent), color-mix(in srgb, var(--error, #F13863) 40%, transparent))'
                : '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))')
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
            fontSize="14px"
            fontWeight="400"
            gap="8px"
            h="var(--dropdownHeight)"
            id={id}
            justifyContent="space-between"
            letterSpacing="-0.02em"
            lineHeight="20px"
            onBlur={(event) => {
              if (!search.leaves(event)) return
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
              if (event.defaultPrevented) return
              search.onKeyDown()
              list.onKeyDown(event)
              if (!searchable || !isLetter(event)) return
              // The browser types it into what has the focus by then
              if (open) search.inputRef.current?.focus()
              else list.show()
            }}
            onKeyUp={(event) => {
              onKeyUp?.(event)
              // Firefox presses the button here, whatever the key did when it went down
              if (event.key === ' ') event.preventDefault()
            }}
            onMouseDown={(event) => {
              onMouseDown?.(event)
              // The focus stays where it is searched, or this would close the list and the press open it again
              if (searchable && open) event.preventDefault()
            }}
            onPointerDown={(event) => {
              onPointerDown?.(event)
              search.onPointerDown(event)
            }}
            pl="11px"
            pos="relative"
            pr="11px"
            py="0"
            role="combobox"
            selectors={{
              '&:active:not(:focus-visible)': !disabled &&
                !error &&
                !open && {
                  borderColor:
                    'var(--borderBold, light-dark(#93939B, #75757F))',
                },
              '&:lang(ja)': { letterSpacing: '0' },
            }}
            styleOrder={1}
            textAlign="left"
            transition="border-color 0.15s, box-shadow 0.15s"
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
                  : 'var(--inputIcon, light-dark(#75757F, #93939B))'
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
              ref={mergeRefs(
                popupRef,
                searchable ? undefined : listRef,
                searchable ? undefined : scrollbarRef,
              )}
              _media={{
                '(pointer: coarse)': {
                  maxH: searchable
                    ? 'min(316px, var(--dropdownRoom))'
                    : 'min(269px, var(--dropdownRoom))',
                },
              }}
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
              aria-labelledby={searchable ? undefined : id}
              as={(searchable ? 'div' : 'ul') as 'div'}
              bg="var(--listBackground, var(--containerBackground, light-dark(#FFFFFF, #2A2A32)))"
              border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
              borderRadius="12px"
              bottom={
                place.up
                  ? searchable
                    ? 'calc(100% + 4px + 1px * var(--dropdownLift, 0))'
                    : 'calc(100% + 4px)'
                  : 'auto'
              }
              boxShadow="0 8px 24px light-dark(#1010151F, #00000080)"
              className={clsx(popupScrollbar, classNames?.list)}
              data-side={place.up ? 'top' : 'bottom'}
              display={searchable && 'flex'}
              flexDirection={searchable && 'column'}
              id={searchable ? undefined : `${id}-list`}
              left={
                atEnd
                  ? 'auto'
                  : searchable
                    ? 'calc(-1px * var(--dropdownShift, 0))'
                    : '0'
              }
              listStyle="none"
              m="0"
              maxH={
                searchable
                  ? 'min(264px, var(--dropdownRoom))'
                  : 'min(225px, var(--dropdownRoom))'
              }
              minW={searchable ? '200px' : compact ? '100%' : 'auto'}
              // Focus stays on the field
              onMouseDown={(event) => {
                if (event.target !== search.inputRef.current)
                  event.preventDefault()
              }}
              overflowX={searchable && 'hidden'}
              overflowY={searchable ? 'hidden' : 'auto'}
              overscrollBehavior="contain"
              // The line around it is a part of the 4px, and so is a scrollbar
              pl={searchable ? '0' : '3px'}
              pointerEvents={leaving ? 'none' : 'auto'}
              pos="absolute"
              pr={
                searchable
                  ? '0'
                  : 'max(0px, calc(3px - 1px * var(--scrollbar, 0)))'
              }
              py={searchable ? '0' : '3px'}
              // The list may be wider than the field, which tends to be at the end of a row
              right={atEnd ? '0' : 'auto'}
              role={searchable ? undefined : 'listbox'}
              style={{
                // The field to search in stays where it is over fewer options
                ...(searchable && place.up && { height: place.height }),
                ...(place.field && {
                  position: 'fixed',
                  ...(atEnd
                    ? {
                        left: 'auto',
                        right:
                          document.documentElement.clientWidth -
                          place.field.right,
                        minWidth: Math.max(place.field.width, 70),
                      }
                    : {
                        left: place.field.left - (searchable ? place.shift : 0),
                        right: 'auto',
                        width: Math.max(
                          place.field.width,
                          searchable ? MIN_SEARCH_WIDTH : 0,
                        ),
                      }),
                  ...(place.up
                    ? {
                        top: 'auto',
                        bottom:
                          document.documentElement.clientHeight -
                          place.field.top +
                          GAP +
                          place.lift,
                      }
                    : { top: place.field.bottom + GAP, bottom: 'auto' }),
                }),
              }}
              styleOrder={1}
              styleVars={{
                dropdownRoom: `${place.room}px`,
                dropdownShift: searchable ? `${place.shift}` : undefined,
                dropdownLift: searchable ? `${place.lift}` : undefined,
              }}
              // Chrome has Tab stop at what scrolls, which is gone by then
              tabIndex={searchable ? undefined : -1}
              top={place.up ? 'auto' : 'calc(100% + 4px)'}
              w={atEnd ? 'max-content' : '100%'}
              zIndex={1}
            >
              {searchable ? (
                <>
                  <DropdownSearch
                    aria-activedescendant={
                      open && list.active >= 0
                        ? optionId(list.active)
                        : undefined
                    }
                    aria-controls={`${id}-list`}
                    inputRef={search.inputRef}
                    labels={labels}
                    onBlur={(event) => {
                      if (!search.leaves(event)) return
                      // Else the button gets the focus, and tells of it once that is gone
                      if (event.relatedTarget)
                        onBlur?.(
                          event as unknown as FocusEvent<HTMLButtonElement>,
                        )
                      list.close()
                    }}
                    onKeyDown={list.onKeyDown}
                    onSearch={list.search}
                    open={open}
                    value={list.query}
                  />
                  <Box
                    ref={mergeRefs(listRef, scrollbarRef)}
                    aria-labelledby={id}
                    as="ul"
                    className={clsx(
                      popupScrollbar,
                      css({
                        selectors: {
                          // There are no round corners at its top
                          '&::-webkit-scrollbar-track': { mt: '4px' },
                        },
                        styleOrder: 2,
                      }),
                    )}
                    display={items.length > 0 ? 'block' : 'none'}
                    id={`${id}-list`}
                    listStyle="none"
                    m="0"
                    minH="0"
                    overflowY="auto"
                    overscrollBehavior="contain"
                    pb="3px"
                    pl="3px"
                    pos="relative"
                    pr="max(0px, calc(3px - 1px * var(--scrollbar, 0)))"
                    pt="4px"
                    role="listbox"
                    styleOrder={1}
                    tabIndex={-1}
                  >
                    {items}
                  </Box>
                  <div role="status">
                    {items.length === 0 ? (
                      <Box
                        color="var(--caption, light-dark(#595963, #D4D4D9))"
                        fontSize="var(--dropdownText, 14px)"
                        letterSpacing="-0.02em"
                        lineHeight="20px"
                        p="24px 11px 23px"
                        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                        styleOrder={1}
                        textAlign="center"
                      >
                        {labels.empty}
                      </Box>
                    ) : (
                      list.query && (
                        <Box
                          clipPath="inset(50%)"
                          h="1px"
                          overflow="hidden"
                          pos="absolute"
                          styleOrder={1}
                          w="1px"
                          whiteSpace="nowrap"
                        >
                          {labels.results(items.length)}
                        </Box>
                      )
                    )}
                  </div>
                </>
              ) : (
                items
              )}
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
