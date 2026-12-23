'use client'

import { Box, css } from '@devup-ui/react'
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
import { FieldPopup } from '../../utils/FieldPopup'
import { useFieldPopup } from '../../utils/useFieldPopup'
import { useGroupName } from '../../utils/useGroupName'
import { Calendar, type CalendarLabels } from './Calendar'
import { DateField } from './DateField'
import { type Day, partsOf } from './dates'
import { IconCalendar } from './IconCalendar'
import { type Problem, useTyped } from './useTyped'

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

    const popup = useFieldPopup(disabled)

    const message = problem
      ? problem === 'range'
        ? words.outOfRange(min, max)
        : words[problem]
      : error
        ? errorMessage
        : undefined
    const invalid = error || !!problem
    useGroupName(popup.rootRef, id, ariaLabel, labelledBy)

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
        ref={mergeRefs(ref, popup.rootRef)}
        className={className}
        display="inline-flex"
        flexDirection="column"
        maxW="100%"
        onBlur={(event) => {
          onBlur?.(event)
          popup.handleBlur(event)
        }}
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
        <Box pos="relative" styleOrder={1}>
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
            ref={popup.fieldRef}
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
                ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))'
                : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #2E2E2E)))'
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
              ref={popup.buttonRef}
              _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
              }}
              aria-controls={popup.open ? `${id}-calendar` : undefined}
              aria-expanded={popup.open}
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
              onClick={popup.toggle}
              p="0"
              pos="relative"
              styleOrder={1}
              type="button"
            >
              <IconCalendar disabled={disabled} />
            </Box>
          </Box>
          {(popup.open || popup.leaving) && (
            <FieldPopup
              className={classNames?.calendar}
              id={`${id}-calendar`}
              label={words.calendar}
              popup={popup}
              radius={10}
              width={popup.touch ? 340 : 300}
            >
              <Calendar
                key={popup.count}
                dayClassName={classNames?.day}
                isDateDisabled={isDateDisabled}
                labels={words}
                locale={locale}
                max={max}
                min={min}
                onCancel={popup.closeToButton}
                onPick={(day) => {
                  if (day !== value) change(day)
                  else restore()
                  popup.closeToButton()
                }}
                touch={popup.touch}
                value={value}
                weekStart={weekStart}
              />
            </FieldPopup>
          )}
        </Box>
        {message && (
          <FieldError className={classNames?.errorMessage} id={`${id}-error`}>
            {message}
          </FieldError>
        )}
      </Box>
    )
  },
)
