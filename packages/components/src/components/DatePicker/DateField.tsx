import { Box } from '@devup-ui/react'
import { Fragment, type KeyboardEvent, useRef } from 'react'

import { FieldPart } from '../../utils/FieldPart'
import { typeInto } from '../../utils/typeInto'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type Day, partsOf, type Separator, today } from './dates'
import {
  digitsOf,
  LENGTH,
  pastedDate,
  type Segment,
  SEGMENTS,
  stepped,
  type Typed,
  typedOf,
} from './typed'

const PLACEHOLDERS = { year: 'YYYY', month: 'MM', day: 'DD' } as const

interface DateFieldProps {
  /** Of its first part */
  id?: string
  typed: Typed
  value: Day
  labels: Record<Segment, string>
  separator?: Separator
  disabled: boolean
  invalid: boolean
  required: boolean
  describedBy?: string
  /** Called with what is written, and the part it is written up to */
  onType: (typed: Typed, upTo: Segment) => void
  /** Called as a part loses focus, and whether it goes out of the field */
  onLeave?: (segment: Segment, outside: boolean) => void
  /** Called as a key, or the last digit, goes on to what is before or after it */
  onBeyond?: (by: -1 | 1) => void
  /** Called as Tab goes on to what is after it */
  onTab?: () => void
}

/** A part of a date for each of its numbers, which move on to the next one as they are full */
export function DateField({
  id,
  typed,
  value,
  labels,
  separator = '-',
  disabled,
  invalid,
  required,
  describedBy,
  onType,
  onLeave,
  onBeyond,
  onTab,
}: DateFieldProps) {
  const fieldRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<number>(undefined)
  const goTo = (index: number) => {
    const segment = SEGMENTS[index]
    if (segment) {
      fieldRef.current
        ?.querySelector<HTMLInputElement>(`[data-part="${segment}"]`)
        ?.focus()
    } else onBeyond?.(index < 0 ? -1 : 1)
  }

  // Once what is typed is there: leaving a part reads it
  useBrowserLayoutEffect(() => {
    if (nextRef.current !== undefined) goTo(nextRef.current)
    nextRef.current = undefined
  }, [typed])

  const handleKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    segment: Segment,
  ) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { selectionEnd, selectionStart, value: text } = event.currentTarget
    const index = SEGMENTS.indexOf(segment)
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key] as 1 | -1 | undefined
    if (step) {
      const start = typedOf(partsOf(value) ? value : today())[segment]
      onType(
        { ...typed, [segment]: stepped(segment, text, step, start) },
        segment,
      )
    } else if (event.key === 'ArrowLeft' && selectionEnd === 0) {
      goTo(index - 1)
    } else if (event.key === 'ArrowRight' && selectionStart === text.length) {
      goTo(index + 1)
    } else if (event.key === 'Backspace' && !text) {
      goTo(index - 1)
    } else if (/^[-./ ]$/.test(event.key)) {
      if (text) goTo(index + 1)
    } else {
      if (event.key === 'Tab' && !event.shiftKey && segment === 'day') onTab?.()
      return
    }
    event.preventDefault()
  }

  return (
    <Box ref={fieldRef} as="span" display="flex" styleOrder={1}>
      {SEGMENTS.map((segment, index) => (
        <Fragment key={segment}>
          {index > 0 && (
            <Box
              aria-hidden
              as="span"
              color={
                disabled
                  ? 'inherit'
                  : 'var(--inputPlaceholder, light-dark(#75757F, #93939B))'
              }
              lineHeight="20px"
              // A dot has little of its own width, and looks far from the numbers
              mx={separator === '.' ? '-2px' : undefined}
              styleOrder={1}
            >
              {separator}
            </Box>
          )}
          <FieldPart
            aria-describedby={describedBy}
            aria-label={labels[segment]}
            aria-required={required || undefined}
            data-part={segment}
            disabled={disabled}
            id={segment === 'year' ? id : undefined}
            invalid={invalid}
            onBlur={(event) =>
              onLeave?.(
                segment,
                !fieldRef.current?.contains(event.relatedTarget),
              )
            }
            onChange={(event) => {
              const { text, next } = typeInto(
                event,
                typed[segment],
                LENGTH[segment],
                (written) => digitsOf(segment, written),
              )
              if (next) nextRef.current = index + 1
              onType({ ...typed, [segment]: text }, segment)
            }}
            onKeyDown={(event) => handleKeyDown(event, segment)}
            onPaste={(event) => {
              const date = pastedDate(event.clipboardData.getData('text'))
              if (!date) return
              event.preventDefault()
              onType(date, 'day')
            }}
            placeholder={PLACEHOLDERS[segment]}
            value={typed[segment]}
          />
        </Fragment>
      ))}
    </Box>
  )
}
