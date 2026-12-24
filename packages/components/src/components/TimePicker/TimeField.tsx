import { Box } from '@devup-ui/react'
import { Fragment, type KeyboardEvent, type RefObject, useRef } from 'react'

import { FieldPart } from '../../utils/FieldPart'
import { pageFont } from '../../utils/pageFont'
import { typeInto } from '../../utils/typeInto'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type Limits, type Time, timeNow } from './times'
import {
  type Clock,
  digitsOf,
  isBlank,
  partsWith,
  pastedTime,
  type Period,
  type Segment,
  stepped,
  type Typed,
  typedOf,
} from './typed'
import type { Units, Words } from './words'

const PLACEHOLDERS = { hour: 'HH', minute: 'MM', second: 'SS' } as const

interface TimeFieldProps {
  partsRef: RefObject<HTMLSpanElement | null>
  typed: Typed
  value: Time | undefined
  clock: Clock
  limits: Limits
  words: Words
  /** Written after the numbers, in place of colons between them */
  units?: Units
  labels: Record<Segment | 'period', string>
  disabled: boolean
  invalid: boolean
  required: boolean
  describedBy?: string
  /** Called with what is written, and the part it is written up to */
  onType: (typed: Typed, upTo: Segment | 'period') => void
  onLeave: (outside: boolean) => void
}

/** Focuses the first number that is missing, or the first one there is */
export function focusParts(parts: HTMLElement | null) {
  const numbers = [...(parts?.querySelectorAll('input') ?? [])]
  ;(numbers.find(({ value }) => !value) ?? numbers[0])?.focus()
}

/** A part of a time for each of its numbers, which move on to the next one as they are full, and one for the half of the day */
export function TimeField({
  partsRef,
  typed,
  value,
  clock,
  limits,
  words,
  units,
  labels,
  disabled,
  invalid,
  required,
  describedBy,
  onType,
  onLeave,
}: TimeFieldProps) {
  const nextRef = useRef<Segment>(undefined)
  const blank = isBlank(typed)
  const numbers = partsWith(clock.seconds)
  const parts: (Segment | 'period')[] = !clock.hour12
    ? numbers
    : words.periodFirst
      ? ['period', ...numbers]
      : [...numbers, 'period']
  const goTo = (part: Segment | 'period' | undefined) =>
    partsRef.current
      ?.querySelector<HTMLElement>(`[data-part="${part}"]`)
      ?.focus()

  // Once what is typed is there: leaving a part reads it
  useBrowserLayoutEffect(() => {
    if (nextRef.current) goTo(nextRef.current)
    nextRef.current = undefined
  }, [typed])

  const setPeriod = (period: Period) => onType({ ...typed, period }, 'period')
  const turnPeriod = () => setPeriod(typed.period === 'pm' ? 'am' : 'pm')

  const handleKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    part: Segment | 'period',
  ) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const input =
      event.currentTarget instanceof HTMLInputElement
        ? event.currentTarget
        : undefined
    const index = parts.indexOf(part)
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key] as 1 | -1 | undefined
    if (step && part === 'period') {
      turnPeriod()
    } else if (step) {
      const segment = part as Segment
      const start = typedOf(value ?? timeNow(limits), clock)[segment]
      onType(
        {
          ...typed,
          [segment]: stepped(
            segment,
            typed[segment],
            step,
            start,
            clock,
            limits.step,
          ),
        },
        segment,
      )
    } else if (part === 'period' && /^[ap]$/i.test(event.key)) {
      setPeriod(event.key.toLowerCase() === 'a' ? 'am' : 'pm')
    } else if (event.key === 'ArrowLeft' && !input?.selectionEnd) {
      goTo(parts[index - 1])
    } else if (
      event.key === 'ArrowRight' &&
      (!input || input.selectionStart === input.value.length)
    ) {
      goTo(parts[index + 1])
    } else if (event.key === 'Backspace' && !input?.value) {
      goTo(parts[index - 1])
    } else if (input && /^[:. ]$/.test(event.key)) {
      if (input.value) goTo(parts[index + 1])
    } else {
      return
    }
    event.preventDefault()
  }

  const beside = (text: string, strong: boolean) => (
    <Box
      aria-hidden
      as="span"
      color={
        disabled || strong
          ? 'inherit'
          : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
      }
      lineHeight="20px"
      // Between two numbers with their units
      mr={strong ? '4px' : '0'}
      styleOrder={1}
      whiteSpace="nowrap"
    >
      {text}
    </Box>
  )

  return (
    <Box
      ref={partsRef}
      _media={{ '(hover: hover) and (pointer: fine)': { display: 'flex' } }}
      as="span"
      // A sheet has the time picked where there is no mouse
      display="none"
      gap="2px"
      onBlur={({ currentTarget, relatedTarget }) =>
        onLeave(!currentTarget.contains(relatedTarget))
      }
      styleOrder={1}
    >
      {parts.map((part) =>
        part === 'period' ? (
          <Box
            key={part}
            _focus={{
              bg: 'var(--primary20, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
            }}
            aria-describedby={describedBy}
            aria-label={`${labels.period}, ${words[typed.period || 'am']}`}
            as="button"
            bg="transparent"
            border="none"
            borderRadius="4px"
            className={pageFont}
            color={
              disabled || typed.period || !blank
                ? 'inherit'
                : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
            }
            cursor={disabled ? 'not-allowed' : 'pointer'}
            data-part={part}
            disabled={disabled}
            fontSize="inherit"
            h="20px"
            letterSpacing="inherit"
            lineHeight="20px"
            onClick={turnPeriod}
            onKeyDown={(event) => handleKeyDown(event, part)}
            onMouseDown={(event) => {
              // Safari does not focus a button that is pressed
              event.preventDefault()
              event.currentTarget.focus()
            }}
            outline="none"
            px="2px"
            py="0"
            styleOrder={1}
            type="button"
            whiteSpace="nowrap"
          >
            {words[typed.period || 'am']}
          </Box>
        ) : (
          <Fragment key={part}>
            {!units && part !== 'hour' && beside(':', false)}
            <FieldPart
              aria-describedby={describedBy}
              aria-label={labels[part]}
              aria-required={required || undefined}
              data-part={part}
              disabled={disabled}
              invalid={invalid}
              onChange={(event) => {
                const { text, next } = typeInto(
                  event,
                  typed[part],
                  2,
                  (written) => digitsOf(part, written),
                )
                if (next) nextRef.current = numbers[numbers.indexOf(part) + 1]
                onType({ ...typed, [part]: text }, part)
              }}
              onKeyDown={(event) => handleKeyDown(event, part)}
              onPaste={(event) => {
                const time = pastedTime(
                  event.clipboardData.getData('text'),
                  clock,
                  words,
                )
                if (!time) return
                event.preventDefault()
                onType(time, parts.at(-1)!)
              }}
              placeholder={PLACEHOLDERS[part]}
              value={typed[part]}
            />
            {units && beside(units[`${part}Unit`], true)}
          </Fragment>
        ),
      )}
    </Box>
  )
}
