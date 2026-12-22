'use client'

import { Box, css, keyframes, Text } from '@devup-ui/react'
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
import { useLeaving } from '../../utils/modal'
import { usePopupPlace } from '../../utils/usePopupPlace'
import { Calendar, type CalendarLabels } from './Calendar'
import { DateField } from './DateField'
import { type Day, partsOf } from './dates'
import { IconCalendar } from './IconCalendar'
import { type Problem, useTyped } from './useTyped'

const unfoldDown = keyframes({
  from: { clipPath: 'inset(0 -8px 100%)' },
  to: { clipPath: 'inset(-8px -8px -8px)' },
})
const foldDown = keyframes({
  from: { clipPath: 'inset(-8px -8px -8px)' },
  to: { clipPath: 'inset(0 -8px 100%)' },
})
const unfoldUp = keyframes({
  from: { clipPath: 'inset(100% -8px 0)' },
  to: { clipPath: 'inset(-8px -8px -8px)' },
})
const foldUp = keyframes({
  from: { clipPath: 'inset(-8px -8px -8px)' },
  to: { clipPath: 'inset(100% -8px 0)' },
})
/** Milliseconds a closed calendar takes to go */
const LEAVE = 150
/** Pixels between the field and the calendar */
const GAP = 4

export interface DatePickerLabels extends Partial<CalendarLabels> {
  /** Names the part of the field for the day */
  day?: string
  /** Names the button that opens the calendar */
  open?: string
  /** Names the calendar */
  calendar?: string
  /** Tells that there is no such day, as February 31 */
  missing?: string
  /** Tells that a day is before the first or after the last one there is to pick */
  outOfRange?: (min: string, max: string) => string
  /** Tells that a day cannot be picked */
  unavailable?: string
}

export interface DatePickerProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'defaultValue' | 'onChange'
> {
  /** The day as `2026-12-22`, or nothing, for a controlled picker */
  value?: string
  /** The day at first, for an uncontrolled picker */
  defaultValue?: string
  /** Called with the day the user picks or types, or with nothing once it is cleared */
  onChange?: (value: string) => void
  /** The first day there is to pick */
  min?: string
  /** The last day there is to pick */
  max?: string
  /** Whether a day between them cannot be picked */
  isDateDisabled?: (day: string) => boolean
  /** The language of the names of days and months */
  locale?: string
  /** The day weeks start on, from 0 for Sunday to 6 */
  weekStart?: number
  name?: string
  form?: string
  /** Whether a form around it asks for a day before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  /** As wide as what is around it when left out */
  width?: number | string
  labels?: DatePickerLabels
  classNames?: {
    field?: string
    calendar?: string
    day?: string
    errorMessage?: string
  }
  colors?: {
    primary?: string
    /** Under the mouse */
    primaryBackground?: string
    primaryFocus?: string
    /** Behind the part that is typed */
    primary20?: string
    /** Behind the year or month that is picked */
    active?: string
    error?: string
    text?: string
    caption?: string
    border?: string
    icon?: string
    /** Behind the calendar */
    background?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    inputPlaceholder?: string
  }
}

const LABELS = {
  back: 'Back',
  calendar: 'Choose a date',
  cancel: 'Cancel',
  confirm: 'Confirm',
  day: 'Day',
  missing: 'There is no such date',
  month: 'Month',
  nextMonth: 'Next month',
  open: 'Open the calendar',
  outOfRange: (min: string, max: string) => `Pick a date from ${min} to ${max}`,
  previousMonth: 'Previous month',
  unavailable: 'This date cannot be picked',
  year: 'Year',
}

/** A field for a date that is typed, or picked in a calendar */
export const DatePicker = forwardRef<HTMLDivElement, DatePickerProps>(
  function DatePicker(
    {
      value: valueProp,
      defaultValue = '',
      onChange,
      min: minProp,
      max: maxProp,
      isDateDisabled,
      locale = 'en',
      weekStart = 0,
      name,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      width = '100%',
      labels,
      className,
      classNames,
      colors,
      id: idProp,
      onBlur,
      'aria-describedby': describedBy,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const id = idProp ?? generatedId
    const rootRef = useRef<HTMLDivElement>(null)
    const fieldRef = useRef<HTMLDivElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const popupRef = useRef<HTMLDivElement>(null)
    const formRef = useRef<HTMLInputElement>(null)
    const [innerValue, setInnerValue] = useState(defaultValue)
    const given = valueProp ?? innerValue
    const value = partsOf(given) ? given : ''
    const min = partsOf(minProp) ? minProp! : '1900-01-01'
    const max = partsOf(maxProp) ? maxProp! : '2100-12-31'
    const words = { ...LABELS, ...labels }

    const change = (next: Day) => {
      setInnerValue(next)
      onChange?.(next)
    }
    const { typed, problem, write, leave, restore } = useTyped({
      lastYear: partsOf(max)!.year,
      onChange: change,
      problemOf: (day): Problem | undefined =>
        day < min || day > max
          ? 'range'
          : isDateDisabled?.(day)
            ? 'unavailable'
            : undefined,
      value,
    })

    // How it opened, which a new one starts from; a tablet can get a mouse
    const [opened, setOpened] = useState({
      count: 0,
      open: false,
      touch: false,
    })
    // Closed for good, not until it is enabled again
    if (disabled && opened.open) setOpened({ ...opened, open: false })
    const open = opened.open && !disabled
    const leaving = useLeaving(open, LEAVE)
    const show = () =>
      setOpened({
        count: opened.count + 1,
        open: true,
        touch: !window.matchMedia?.('(hover: hover) and (pointer: fine)')
          .matches,
      })
    const close = () => setOpened((current) => ({ ...current, open: false }))
    const closeToButton = () => {
      close()
      buttonRef.current?.focus()
    }
    const place = usePopupPlace({
      fieldRef,
      gap: GAP,
      maxHeight: Number.POSITIVE_INFINITY,
      onLost: close,
      open,
      popupRef,
    })

    useEffect(() => {
      if (!open) return
      const pressedAway = (event: PointerEvent) => {
        if (!rootRef.current?.contains(event.target as Node)) close()
      }
      document.addEventListener('pointerdown', pressedAway)
      return () => document.removeEventListener('pointerdown', pressedAway)
    }, [open])

    const message = problem
      ? problem === 'range'
        ? words.outOfRange(min, max)
        : words[problem]
      : error
        ? errorMessage
        : undefined
    const invalid = error || !!problem
    // A `Label` names the first part alone, and not the parts together
    useEffect(() => {
      const root = rootRef.current
      const text = document.querySelector(
        `label[for="${CSS.escape(id)}"]`,
      )?.textContent
      if (!root || !text || ariaLabel || labelledBy) return
      root.setAttribute('aria-label', text)
      return () => root.removeAttribute('aria-label')
    }, [ariaLabel, id, labelledBy])

    // What a form cannot see for itself: a day that is written and not taken
    useEffect(() => {
      formRef.current?.setCustomValidity(problem ? (message ?? '') : '')
    }, [message, problem])
    const resetRef = useRef<() => void>(undefined)
    resetRef.current = () => {
      setInnerValue(defaultValue)
      restore()
    }
    useEffect(() => {
      const owner = formRef.current?.form
      const reset = () => resetRef.current?.()
      owner?.addEventListener('reset', reset)
      return () => owner?.removeEventListener('reset', reset)
    }, [form])

    return (
      <Box
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        role="group"
        {...props}
        ref={mergeRefs(ref, rootRef)}
        className={className}
        display="inline-block"
        maxW="100%"
        onBlur={(event) => {
          onBlur?.(event)
          const next = event.relatedTarget
          if (open && next && !event.currentTarget.contains(next)) close()
        }}
        pos="relative"
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryBackground: colors?.primaryBackground,
          primaryFocus: colors?.primaryFocus,
          primary20: colors?.primary20,
          dateActive: colors?.active,
          error: colors?.error,
          text: colors?.text,
          caption: colors?.caption,
          border: colors?.border,
          dateIcon: colors?.icon,
          containerBackground: colors?.background,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          inputPlaceholder: colors?.inputPlaceholder,
          dateWidth: typeof width === 'number' ? `${width}px` : width,
        }}
        w="var(--dateWidth)"
      >
        {/* Sends the day with a form, and keeps one that is missing or wrong from being sent */}
        <input
          ref={formRef}
          aria-hidden
          className={css({
            border: 'none',
            boxSize: '100%',
            inset: '0',
            opacity: 0,
            p: '0',
            pointerEvents: 'none',
            pos: 'absolute',
            styleOrder: 1,
          })}
          disabled={disabled}
          form={form}
          name={name}
          onChange={(event) => {
            // The browser fills it in
            if (partsOf(event.target.value)) change(event.target.value)
          }}
          onFocus={() => document.getElementById(id)?.focus()}
          required={required}
          tabIndex={-1}
          type="text"
          value={value}
        />
        <Box
          ref={fieldRef}
          _focusWithin={
            !invalid && {
              borderColor: 'transparent',
              boxShadow:
                '0 0 0 1px var(--primary, light-dark(#674DC7, #8163E1))',
            }
          }
          _media={{
            '(hover: hover)': {
              _hover: !disabled &&
                !invalid && {
                  borderColor: 'transparent',
                  boxShadow:
                    '0 0 0 1px var(--primary, light-dark(#674DC7, #8163E1))',
                },
            },
          }}
          alignItems="center"
          bg={
            disabled
              ? 'var(--inputDisabledBackground, light-dark(#F0F0F3, #414244))'
              : 'var(--inputBackground, light-dark(#FFFFFF, #2E2E2E))'
          }
          border="1px solid"
          borderColor={
            invalid
              ? 'var(--error, light-dark(#D52B2E, #FF5B5E))'
              : 'var(--border, light-dark(#E4E4E4, #434343))'
          }
          borderRadius="6px"
          className={classNames?.field}
          color={
            disabled
              ? 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))'
              : 'var(--text, light-dark(#272727, #F6F6F6))'
          }
          cursor={disabled ? 'not-allowed' : 'text'}
          display="flex"
          fontSize={['14px', null, null, null, '15px']}
          gap="10px"
          h="50px"
          justifyContent="space-between"
          letterSpacing={['-0.02em', null, null, null, '-0.03em']}
          onMouseDown={(event) => {
            // The room beside the parts belongs to them
            if (event.target !== event.currentTarget || disabled) return
            event.preventDefault()
            document.getElementById(id)?.focus()
          }}
          pl="9px"
          pos="relative"
          pr="11px"
          styleOrder={1}
        >
          <DateField
            describedBy={joinIds(describedBy, message && `${id}-error`)}
            disabled={disabled}
            id={id}
            invalid={invalid}
            labels={words}
            onLeave={leave}
            onType={write}
            required={required}
            typed={typed}
            value={value}
          />
          <Box
            ref={buttonRef}
            _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
            _focusVisible={{
              outline:
                '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            }}
            aria-controls={open ? `${id}-calendar` : undefined}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label={words.open}
            as="button"
            bg="transparent"
            border="none"
            borderRadius="4px"
            color="inherit"
            cursor={disabled ? 'not-allowed' : 'pointer'}
            disabled={disabled}
            display="flex"
            flexShrink="0"
            onClick={() => (open ? close() : show())}
            p="0"
            pos="relative"
            styleOrder={1}
            type="button"
          >
            <IconCalendar disabled={disabled} />
          </Box>
        </Box>
        {(open || leaving) && (
          <Box
            ref={popupRef}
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
            aria-label={words.calendar}
            bg="var(--containerBackground, light-dark(#FFFFFF, #1E1E1E))"
            border="none"
            borderRadius="10px"
            bottom={place.up ? 'calc(100% + 4px)' : 'auto'}
            boxShadow="0 0 0 1px var(--dateBorder, var(--border, light-dark(#E4E4E4, #434343))), 0 2px 4px light-dark(#0000001A, #FFFFFF1A)"
            className={classNames?.calendar}
            color="inherit"
            data-side={place.up ? 'top' : 'bottom'}
            id={`${id}-calendar`}
            left="calc(-1 * var(--dateShift))"
            m="0"
            maxH="var(--dateRoom)"
            maxW="calc(100vw - 16px)"
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              // A dialog around it stays open
              event.preventDefault()
              event.stopPropagation()
              closeToButton()
            }}
            overflowY="auto"
            p="0"
            pointerEvents={leaving ? 'none' : 'auto'}
            pos="absolute"
            right="auto"
            role="dialog"
            style={
              place.field && {
                position: 'fixed',
                left: place.field.left - place.shift,
                ...(place.up
                  ? {
                      top: 'auto',
                      bottom:
                        document.documentElement.clientHeight -
                        place.field.top +
                        GAP,
                    }
                  : { top: place.field.bottom + GAP, bottom: 'auto' }),
              }
            }
            styleOrder={1}
            styleVars={{
              dateRoom: Number.isFinite(place.room)
                ? `${place.room}px`
                : 'none',
              dateShift: `${place.shift}px`,
            }}
            textAlign="center"
            top={place.up ? 'auto' : 'calc(100% + 4px)'}
            w={opened.touch ? '340px' : '300px'}
            zIndex={1}
          >
            <Calendar
              key={opened.count}
              dayClassName={classNames?.day}
              isDateDisabled={isDateDisabled}
              labels={words}
              locale={locale}
              max={max}
              min={min}
              onCancel={closeToButton}
              onPick={(day) => {
                if (day !== value) change(day)
                else restore()
                closeToButton()
              }}
              touch={opened.touch}
              value={value}
              weekStart={weekStart}
            />
          </Box>
        )}
        {message && (
          <Text
            bottom="-8px"
            className={clsx(classNames?.errorMessage)}
            color="var(--error, light-dark(#D52B2E, #FF5B5E))"
            fontSize="12px"
            id={`${id}-error`}
            left="0"
            pos="absolute"
            role="alert"
            styleOrder={1}
            transform="translateY(100%)"
          >
            {message}
          </Text>
        )}
      </Box>
    )
  },
)
