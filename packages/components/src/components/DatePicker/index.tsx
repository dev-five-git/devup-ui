'use client'

import { Box } from '@devup-ui/react'
import { type ComponentProps, forwardRef, useId, useState } from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { FieldFrame } from '../../utils/FieldFrame'
import { FieldPopup } from '../../utils/FieldPopup'
import { FormValue } from '../../utils/FormValue'
import { IconCalendar } from '../../utils/icons'
import { useAway } from '../../utils/useAway'
import { useFieldPopup } from '../../utils/useFieldPopup'
import { useGroupName } from '../../utils/useGroupName'
import { Calendar, type CalendarLabels } from './Calendar'
import { DateField } from './DateField'
import { type Day, partsOf, type Separator, writtenDay } from './dates'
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
  /** What is between the year, the month and the day in the field. `value` has a hyphen with any of them */
  separator?: Separator
  /** The day weeks start on, from 0 for Sunday to 6 */
  weekStart?: number
  name?: string
  form?: string
  /** Whether a form around it asks for a day before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  /** Pixels, or a CSS width such as "100%". No wider than what it is in */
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
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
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
      separator,
      weekStart = 0,
      name,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      width = 200,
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
    const { typed, wrong, problem, write, leave, tell, restore } = useTyped({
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
    const { isAway } = useAway(popup.rootRef, tell)

    const tellOf = (of: Problem | undefined) =>
      of === 'range'
        ? words.outOfRange(
            writtenDay(min, separator),
            writtenDay(max, separator),
          )
        : of && words[of]
    const message = tellOf(problem) ?? (error ? errorMessage : undefined)
    const invalid = error || !!problem
    useGroupName(popup.rootRef, id, ariaLabel, labelledBy)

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
          isAway(event)
          popup.handleBlur(event)
        }}
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          // Those of the theme belong to its own `primary`
          primaryActive: colors?.primary && 'initial',
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          primaryHover: colors?.primary && 'initial',
          secondary: colors?.primary && 'initial',
          dateHover: colors?.primaryBackground,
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
        {/* The calendar is under the message as well, which tells of what is typed */}
        <Box ref={popup.fieldRef} pos="relative" styleOrder={1}>
          <FormValue
            disabled={disabled}
            form={form}
            name={name}
            onFill={(day) => {
              if (partsOf(day)) change(day)
            }}
            onFocus={() => document.getElementById(id)?.focus()}
            onReset={() => {
              setInnerValue(defaultValue)
              restore()
            }}
            problem={tellOf(wrong)}
            required={required}
            value={value}
          />
          <FieldFrame
            className={classNames?.field}
            disabled={disabled}
            invalid={invalid}
            onClick={(event) => {
              if (!(event.target as Element).closest('button')) {
                popup.openBeside('press')
              }
            }}
            onMouseDown={(event) => {
              // The room beside the parts belongs to them
              if (event.target !== event.currentTarget || disabled) return
              event.preventDefault()
              document.getElementById(id)?.focus()
            }}
            open={popup.open}
          >
            <DateField
              describedBy={joinIds(describedBy, message && `${id}-error`)}
              disabled={disabled}
              id={id}
              invalid={invalid}
              labels={words}
              onLeave={leave}
              onTab={popup.closeBeside}
              onType={(next, upTo) => {
                write(next, upTo)
                popup.openBeside('key')
              }}
              required={required}
              separator={separator}
              typed={typed}
              value={value}
            />
            <Box
              ref={popup.buttonRef}
              _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                outlineOffset: '2px',
              }}
              aria-controls={popup.open ? `${id}-calendar` : undefined}
              aria-expanded={popup.open}
              aria-haspopup="dialog"
              aria-label={words.open}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="4px"
              color={
                disabled
                  ? 'inherit'
                  : 'var(--dateIcon, var(--inputIcon, light-dark(#75757F, #93939B)))'
              }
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
              <IconCalendar />
            </Box>
          </FieldFrame>
          {message && (
            <FieldError className={classNames?.errorMessage} id={`${id}-error`}>
              {message}
            </FieldError>
          )}
          {(popup.open || popup.leaving) && (
            <FieldPopup
              className={classNames?.calendar}
              id={`${id}-calendar`}
              label={words.calendar}
              popup={popup}
              width={popup.touch ? 312 : 256}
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
                takesFocus={!popup.beside}
                touch={popup.touch}
                typed={typed}
                value={value}
                weekStart={weekStart}
              />
            </FieldPopup>
          )}
        </Box>
      </Box>
    )
  },
)
