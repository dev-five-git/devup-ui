'use client'

import { Box, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  Fragment,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldButton } from '../../utils/FieldButton'
import { FieldError } from '../../utils/FieldError'
import { FieldFrame } from '../../utils/FieldFrame'
import { FormValue } from '../../utils/FormValue'
import { IconCalendar } from '../../utils/icons'
import { useFieldPopup } from '../../utils/useFieldPopup'
import { useGroupName } from '../../utils/useGroupName'
import { BottomSheet } from '../BottomSheet'
import { DateField } from '../DatePicker/DateField'
import {
  type Day,
  partsOf,
  type Separator,
  writtenDay,
} from '../DatePicker/dates'
import { typedOf } from '../DatePicker/typed'
import { wordsOf } from '../DatePicker/words'
import { NOTHING, type Period, type Side } from './period'
import type { PeriodLabels } from './PeriodCalendar'
import { PeriodPopup } from './PeriodPopup'
import { PeriodSteps } from './PeriodSteps'
import { useTypedPeriod } from './useTypedPeriod'

export type { Period } from './period'

export interface PeriodPickerLabels extends Partial<PeriodLabels> {
  /** Names the part of a date for the day */
  day?: string
  /** Names the button that opens the calendar */
  open?: string
  /** Names the calendar */
  calendar?: string
  /** Names the handle of the sheet, which closes it */
  close?: string
  /** Tells that there is no such day, as February 31 */
  missing?: string
  /** Tells that a day is before the first or after the last one there is to pick */
  outOfRange?: (min: string, max: string) => string
  /** Tells that a day cannot be picked */
  unavailable?: string
  /** Tells that the end is before the start */
  order?: string
  /** Tells that a period is too long */
  tooLong?: (days: number) => string
}

export interface PeriodPickerProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'defaultValue' | 'onChange'
> {
  /** The first and the last day as `2026-12-22`, or two empty strings, for a controlled picker */
  value?: Period
  /** The period at first, for an uncontrolled picker */
  defaultValue?: Period
  /** Called with a whole period once it is typed or confirmed, or with two empty strings once it is cleared */
  onChange?: (value: Period) => void
  /** The first day there is to pick */
  min?: string
  /** The last day there is to pick */
  max?: string
  /** The most days a period can have, with the first and the last one */
  maxDays?: number
  /** Whether a day cannot be the first or the last one. It can be between them */
  isDateDisabled?: (day: string) => boolean
  /** The language of the names of days and months, such as `ko` */
  locale?: string
  /** What is between the year, the month and the day. `value` has a hyphen with any of them. Without it the field of a device without a mouse has the words of `locale` */
  separator?: Separator
  /** The day weeks start on, from 0 for Sunday */
  weekStart?: number
  /** Send the days with a form */
  startName?: string
  endName?: string
  form?: string
  /** Whether a form around it asks for a period before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  /** In the field of a device without a mouse, while there is no period */
  placeholder?: string
  /** Pixels, or a CSS width such as "100%". No wider than what it is in */
  width?: number | string
  labels?: PeriodPickerLabels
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
    /** Behind the days between the start and the one under the mouse */
    primaryBackground?: string
    primaryFocus?: string
    /** Behind the days of the period, and the part that is typed */
    primary20?: string
    /** Behind the year or the month that is picked */
    active?: string
    error?: string
    text?: string
    caption?: string
    border?: string
    icon?: string
    /** Of days of the months beside one */
    inputIcon?: string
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
  calendar: 'Choose a period',
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Confirm',
  day: 'Day',
  done: 'Done',
  end: 'End',
  missing: 'There is no such date',
  month: 'Month',
  next: 'Next',
  nextMonth: 'Next month',
  open: 'Open the calendar',
  order: 'The end is before the start',
  outOfRange: (min: string, max: string) => `Pick a date from ${min} to ${max}`,
  previous: 'Back',
  previousMonth: 'Previous month',
  reset: 'Reset',
  start: 'Start',
  today: 'Today',
  tooLong: (days: number) => `Pick up to ${days} days`,
  unavailable: 'This date cannot be picked',
  year: 'Year',
}

const SIDES: Side[] = ['start', 'end']

/** A field for the first and the last day of a period, which are typed, or picked in a calendar */
export const PeriodPicker = forwardRef<HTMLDivElement, PeriodPickerProps>(
  function PeriodPicker(
    {
      value: valueProp,
      defaultValue = NOTHING,
      onChange,
      min: minProp,
      max: maxProp,
      maxDays = Number.POSITIVE_INFINITY,
      isDateDisabled,
      locale = 'en',
      separator,
      weekStart = 0,
      startName,
      endName,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      placeholder = 'Select a period',
      width = 300,
      labels,
      className,
      classNames,
      colors,
      id: idProp,
      onBlur,
      onPointerDown,
      onPointerUp,
      'aria-describedby': describedBy,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const id = idProp ?? generatedId
    const startRef = useRef<HTMLDivElement>(null)
    const endRef = useRef<HTMLDivElement>(null)
    const touchRef = useRef<HTMLButtonElement>(null)
    /** Whether a press is on it now. Focus may go nowhere with it: Safari gives none to buttons */
    const pressedRef = useRef(false)
    const [innerValue, setInnerValue] = useState(defaultValue)
    const [opened, setOpened] = useState(false)
    const given = valueProp ?? innerValue
    const value =
      partsOf(given.start) && partsOf(given.end) && given.start <= given.end
        ? given
        : NOTHING
    const min = partsOf(minProp) ? minProp! : '1900-01-01'
    const max = partsOf(maxProp) ? maxProp! : '2100-12-31'
    const words = { ...LABELS, ...labels }
    const names = useMemo(() => wordsOf(locale), [locale])
    const popup = useFieldPopup(disabled)

    const change = (next: Period) => {
      setInnerValue(next)
      onChange?.(next)
    }
    const problemOf = (day: Day) =>
      day < min || day > max
        ? 'range'
        : isDateDisabled?.(day)
          ? 'unavailable'
          : undefined
    const typed = useTypedPeriod({
      lastYear: partsOf(max)!.year,
      maxDays,
      onChange: change,
      open: popup.open,
      problemOf,
      value,
    })
    useGroupName(popup.rootRef, id, ariaLabel, labelledBy)

    const message = typed.problem
      ? {
          length: words.tooLong(maxDays),
          missing: words.missing,
          order: words.order,
          range: words.outOfRange(
            writtenDay(min, separator),
            writtenDay(max, separator),
          ),
          unavailable: words.unavailable,
        }[typed.problem]
      : error
        ? errorMessage
        : undefined
    const errorIds = joinIds(describedBy, message && `${id}-error`)

    /** Focuses the first part of a side, or its last one */
    const focusSide = (side: Side, last = false) => {
      const { current } = side === 'start' ? startRef : endRef
      const parts = current?.querySelectorAll('input')
      parts?.[last ? parts.length - 1 : 0]?.focus()
    }
    const brief = (day: Day) =>
      separator ? writtenDay(day, separator) : names.brief(day)
    const calendar = {
      dayClassName: classNames?.day,
      isOpen: (day: Day) => !problemOf(day),
      labels: words,
      locale,
      max,
      maxDays,
      min,
      weekStart,
    }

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
          typed.leave(
            !pressedRef.current &&
              !event.currentTarget.contains(event.relatedTarget),
          )
          popup.handleBlur(event)
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event)
          pressedRef.current = true
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event)
          pressedRef.current = false
        }}
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          primaryBackground: colors?.primaryBackground,
          // Those of the theme belong to its own `primary`
          primaryActive: colors?.primary && 'initial',
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          primaryHover: colors?.primary && 'initial',
          secondary: colors?.primary && 'initial',
          primary20: colors?.primary20,
          dateActive: colors?.active,
          error: colors?.error,
          text: colors?.text,
          caption: colors?.caption,
          border: colors?.border,
          dateIcon: colors?.icon,
          otherDays: colors?.inputIcon,
          containerBackground: colors?.background,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          inputPlaceholder: colors?.inputPlaceholder,
          periodWidth: typeof width === 'number' ? `${width}px` : width,
        }}
        w="var(--periodWidth)"
      >
        {/* The calendar is under the message as well, which tells of what is typed */}
        <Box ref={popup.fieldRef} pos="relative" styleOrder={1}>
          {SIDES.map((side) => (
            <FormValue
              key={side}
              disabled={disabled}
              form={form}
              id={side === 'start' ? id : undefined}
              name={side === 'start' ? startName : endName}
              onFill={(day) => {
                if (partsOf(day)) typed.write(side, typedOf(day))
              }}
              onFocus={() => {
                // One of them is hidden, and does not take it
                touchRef.current?.focus()
                focusSide(side)
              }}
              onReset={() => {
                setInnerValue(defaultValue)
                typed.restore()
              }}
              problem={typed.at === side ? message : undefined}
              required={required}
              value={value[side]}
            />
          ))}
          <FieldFrame
            className={classNames?.field}
            disabled={disabled}
            invalid={error || !!typed.problem}
            onClick={(event) => {
              if (!(event.target as Element).closest('button')) {
                popup.openBeside('press')
              }
            }}
            onMouseDown={(event) => {
              const target = event.target as Element
              if (disabled || target.closest('input, button')) return
              // The room beside the parts belongs to them
              event.preventDefault()
              focusSide('start')
            }}
            open={popup.open || opened}
          >
            <Flex
              _media={{
                '(hover: hover) and (pointer: fine)': { display: 'flex' },
              }}
              alignItems="center"
              display="none"
              flex="1"
              gap="10px"
              justifyContent="space-between"
              minW="0"
              styleOrder={1}
            >
              <Flex gap="8px" minW="0" styleOrder={1}>
                {SIDES.map((side) => (
                  <Fragment key={side}>
                    {side === 'end' && (
                      <Box
                        aria-hidden
                        as="span"
                        color={
                          disabled
                            ? 'inherit'
                            : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
                        }
                        lineHeight="20px"
                        styleOrder={1}
                      >
                        ~
                      </Box>
                    )}
                    <Box
                      ref={side === 'start' ? startRef : endRef}
                      aria-label={words[side]}
                      role="group"
                      styleOrder={1}
                    >
                      <DateField
                        describedBy={errorIds}
                        disabled={disabled}
                        invalid={error || typed.at === side}
                        labels={words}
                        onBeyond={(by) => {
                          if (by > 0 && side === 'start') focusSide('end')
                          if (by < 0 && side === 'end') focusSide('start', true)
                        }}
                        onTab={side === 'end' ? popup.closeBeside : undefined}
                        onType={(parts) => {
                          typed.write(side, parts)
                          popup.openBeside('key')
                        }}
                        required={required}
                        separator={separator}
                        typed={typed.typed[side]}
                        value={value[side]}
                      />
                    </Box>
                  </Fragment>
                ))}
              </Flex>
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
            </Flex>
            <FieldButton
              buttonRef={touchRef}
              describedBy={errorIds}
              disabled={disabled}
              empty={!value.start}
              onClick={() => setOpened(true)}
              open={opened}
            >
              {value.start
                ? `${brief(value.start)} ~ ${brief(value.end)}`
                : placeholder}
            </FieldButton>
            <Flex
              _media={{
                '(hover: hover) and (pointer: fine)': { display: 'none' },
              }}
              color={
                disabled
                  ? 'inherit'
                  : 'var(--dateIcon, var(--inputIcon, light-dark(#75757F, #93939B)))'
              }
              flexShrink="0"
              styleOrder={1}
            >
              <IconCalendar />
            </Flex>
          </FieldFrame>
          {message && (
            <FieldError className={classNames?.errorMessage} id={`${id}-error`}>
              {message}
            </FieldError>
          )}
          {(popup.open || popup.leaving) && (
            <PeriodPopup
              {...calendar}
              className={classNames?.calendar}
              id={`${id}-calendar`}
              label={words.calendar}
              onCancel={popup.closeToButton}
              onChange={typed.put}
              onConfirm={() => {
                change(typed.period)
                popup.closeToButton()
              }}
              period={typed.period}
              popup={popup}
              ready={typed.done}
              takesFocus={!popup.beside}
              typed={typed.typed}
            />
          )}
        </Box>
        <BottomSheet
          aria-describedby={undefined}
          aria-label={words.calendar}
          className={classNames?.calendar}
          handleLabel={words.close}
          onClose={() => setOpened(false)}
          open={opened && !disabled}
        >
          <PeriodSteps
            {...calendar}
            onCancel={() => setOpened(false)}
            onPick={(period) => {
              change(period)
              setOpened(false)
            }}
            period={value}
            separator={separator}
          />
        </BottomSheet>
      </Box>
    )
  },
)
