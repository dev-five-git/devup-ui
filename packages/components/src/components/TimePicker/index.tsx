'use client'

import { Box, css } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

import { joinIds, mergeRefs } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { FieldFrame } from '../../utils/FieldFrame'
import { FormValue } from '../../utils/FormValue'
import { pageFont } from '../../utils/pageFont'
import { pickerSheet } from '../../utils/pickerSheet'
import { useGroupName } from '../../utils/useGroupName'
import { BottomSheet } from '../BottomSheet'
import { IconClock } from './IconClock'
import { focusParts, TimeField } from './TimeField'
import {
  LAST,
  type Limits,
  readTime,
  refusal,
  type Time,
  writeTime,
} from './times'
import { TimeWheels } from './TimeWheels'
import { type Problem, useTyped } from './useTyped'
import { sayTime, type Units, wordsOf } from './words'

export interface TimePickerLabels extends Partial<Units> {
  /** Names the part for the half of the day, along with the half there is */
  period?: string
  hour?: string
  minute?: string
  second?: string
  /** Above the wheels of a device without a mouse */
  title?: string
  cancel?: string
  confirm?: string
  /** Names the handle of the sheet, which closes it */
  close?: string
  /** Tells that there is no such time, as 25:00 */
  missing?: string
  /** Tells that a time is before the first or after the last one there is to pick */
  outOfRange?: (min: string, max: string) => string
  /** Tells that a time is between two there are to pick */
  offStep?: (minutes: number) => string
}

export interface TimePickerProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'defaultValue' | 'onChange'
> {
  /** The time as `15:43`, or `15:43:11` with `seconds`, or nothing, for a controlled picker */
  value?: string
  /** The time at first, for an uncontrolled picker */
  defaultValue?: string
  /** Called with the time that is typed or picked, or with nothing once it is cleared */
  onChange?: (value: string) => void
  /** The first time there is to pick */
  min?: string
  /** The last time there is to pick, later on the same day */
  max?: string
  /** Minutes from one time to the next, counted from the hour */
  minuteStep?: number
  /** Whether a time has seconds */
  seconds?: boolean
  /** Whether hours go to 12, with the half of the day beside them */
  hour12?: boolean
  /** What is between the numbers: a colon, or the unit of each after it */
  separator?: 'colon' | 'unit'
  /** The language of the halves of the day, such as `ko` */
  locale?: string
  name?: string
  form?: string
  /** Whether a form around it asks for a time before it is sent */
  required?: boolean
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  /** In the field of a device without a mouse, while there is no time */
  placeholder?: string
  /** Pixels, or a CSS width such as "100%". No wider than what it is in */
  width?: number | string
  labels?: TimePickerLabels
  classNames?: {
    field?: string
    sheet?: string
    errorMessage?: string
  }
  colors?: {
    primary?: string
    primaryFocus?: string
    /** Behind the part that is typed */
    primary20?: string
    icon?: string
    error?: string
    title?: string
    text?: string
    caption?: string
    border?: string
    /** Behind the wheels */
    background?: string
    inputBackground?: string
    inputDisabledBackground?: string
    inputDisabledText?: string
    inputPlaceholder?: string
  }
}

const LABELS = {
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Confirm',
  hour: 'Hour',
  hourUnit: 'h',
  minute: 'Minute',
  minuteUnit: 'm',
  missing: 'There is no such time',
  offStep: (minutes: number) => `Pick a time in steps of ${minutes} minutes`,
  outOfRange: (min: string, max: string) => `Pick a time from ${min} to ${max}`,
  period: 'AM or PM',
  second: 'Second',
  secondUnit: 's',
  title: 'Set the time',
}

/** A field for a time that is typed, or picked with wheels where there is no mouse */
export const TimePicker = forwardRef<HTMLDivElement, TimePickerProps>(
  function TimePicker(
    {
      value: valueProp,
      defaultValue = '',
      onChange,
      min,
      max,
      minuteStep = 1,
      seconds = false,
      hour12 = true,
      separator = 'colon',
      locale = 'en',
      name,
      form,
      required = false,
      disabled = false,
      error = false,
      errorMessage,
      placeholder = 'Select a time',
      // Seconds take more room
      width = seconds ? 260 : 200,
      labels,
      className,
      classNames,
      colors,
      id: idProp,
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
    const partsRef = useRef<HTMLSpanElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const [innerValue, setInnerValue] = useState(defaultValue)
    const [opened, setOpened] = useState(false)
    const time = readTime(valueProp ?? innerValue)
    const value = time === undefined ? '' : writeTime(time, seconds)
    const clock = { hour12, seconds }
    const limits: Limits = {
      min: readTime(min) ?? 0,
      max: readTime(max) ?? LAST,
      step: Math.min(Math.max(Math.round(minuteStep) || 1, 1), 60),
    }
    const labelsOf = { ...LABELS, ...labels }
    const words = useMemo(() => wordsOf(locale), [locale])
    const units = separator === 'unit' ? labelsOf : undefined
    const say = (of: Time) => sayTime(of, clock, words, units)
    useGroupName(rootRef, id, ariaLabel, labelledBy)

    const change = (next: Time | undefined) => {
      const text = next === undefined ? '' : writeTime(next, seconds)
      setInnerValue(text)
      onChange?.(text)
    }
    const { typed, problem, write, leave, restore } = useTyped({
      clock,
      onChange: change,
      problemOf: (of): Problem | undefined => refusal(of, limits),
      value: readTime(value),
    })

    const message = problem
      ? {
          missing: labelsOf.missing,
          range: labelsOf.outOfRange(say(limits.min), say(limits.max)),
          step: labelsOf.offStep(limits.step),
        }[problem]
      : error
        ? errorMessage
        : undefined
    const invalid = error || !!problem
    const errorIds = joinIds(describedBy, message && `${id}-error`)

    return (
      <Box
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        role="group"
        {...props}
        ref={mergeRefs(ref, rootRef)}
        className={className}
        display="inline-flex"
        flexDirection="column"
        maxW="100%"
        selectors={{ '&, & *': { boxSizing: 'border-box' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryFocus: colors?.primaryFocus,
          primary20: colors?.primary20,
          timeIcon: colors?.icon,
          error: colors?.error,
          title: colors?.title,
          text: colors?.text,
          caption: colors?.caption,
          border: colors?.border,
          containerBackground: colors?.background,
          inputBackground: colors?.inputBackground,
          inputDisabledBackground: colors?.inputDisabledBackground,
          inputDisabledText: colors?.inputDisabledText,
          inputPlaceholder: colors?.inputPlaceholder,
          timeWidth: typeof width === 'number' ? `${width}px` : width,
        }}
        w="var(--timeWidth)"
      >
        <Box pos="relative" styleOrder={1}>
          <FormValue
            disabled={disabled}
            form={form}
            id={id}
            name={name}
            onFill={(text) => {
              const filled = readTime(text)
              if (filled !== undefined) change(filled)
            }}
            onFocus={() => {
              // One of them is hidden, and does not take it
              buttonRef.current?.focus()
              focusParts(partsRef.current)
            }}
            onReset={() => {
              setInnerValue(defaultValue)
              restore()
            }}
            problem={problem && message}
            required={required}
            value={value}
          />
          <FieldFrame
            className={classNames?.field}
            disabled={disabled}
            invalid={invalid}
            onMouseDown={(event) => {
              const target = event.target as Element
              if (disabled || target.closest('input, button')) return
              // The icon and the room beside the parts belong to them
              event.preventDefault()
              focusParts(partsRef.current)
            }}
            start="icon"
          >
            <IconClock disabled={disabled} />
            <TimeField
              clock={clock}
              describedBy={errorIds}
              disabled={disabled}
              invalid={invalid}
              labels={labelsOf}
              limits={limits}
              onLeave={leave}
              onType={write}
              partsRef={partsRef}
              required={required}
              typed={typed}
              units={units}
              value={time}
              words={words}
            />
            <Box
              ref={buttonRef}
              // All of the field opens the sheet
              _before={{ content: '""', inset: '0', pos: 'absolute' }}
              _media={{
                '(hover: hover) and (pointer: fine)': { display: 'none' },
              }}
              aria-describedby={errorIds}
              aria-expanded={opened}
              aria-haspopup="dialog"
              as="button"
              bg="transparent"
              border="none"
              className={pageFont}
              color={
                disabled || value
                  ? 'inherit'
                  : 'var(--inputPlaceholder, light-dark(#A9A8AB, #CBCBCB))'
              }
              cursor={disabled ? 'not-allowed' : 'pointer'}
              disabled={disabled}
              display="block"
              flex="1"
              fontSize={value ? 'inherit' : ['13px', null, null, null, '14px']}
              letterSpacing={value ? 'inherit' : '-0.02em'}
              lineHeight="1.2"
              minW="0"
              onClick={() => setOpened(true)}
              outline="none"
              overflow="hidden"
              p="0"
              styleOrder={1}
              textAlign="left"
              textOverflow="ellipsis"
              type="button"
              whiteSpace="nowrap"
            >
              {time === undefined ? placeholder : say(time)}
            </Box>
          </FieldFrame>
        </Box>
        {message && (
          <FieldError className={classNames?.errorMessage} id={`${id}-error`}>
            {message}
          </FieldError>
        )}
        <BottomSheet
          aria-describedby={undefined}
          className={clsx(pickerSheet, classNames?.sheet)}
          classNames={{
            content: css({ px: '0', styleOrder: 2 }),
            title: css({ pb: '10px', styleOrder: 2 }),
          }}
          handleLabel={labelsOf.close}
          onClose={() => setOpened(false)}
          open={opened && !disabled}
          title={labelsOf.title}
        >
          <TimeWheels
            clock={clock}
            labels={labelsOf}
            limits={limits}
            onCancel={() => setOpened(false)}
            onPick={(picked) => {
              if (picked !== time) change(picked)
              else restore()
              setOpened(false)
            }}
            units={labelsOf}
            value={time}
            words={words}
          />
        </BottomSheet>
      </Box>
    )
  },
)
