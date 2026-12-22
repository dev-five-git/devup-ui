import { Box, Input } from '@devup-ui/react'
import { clsx } from 'clsx'
import { Fragment, type KeyboardEvent, useRef } from 'react'

import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type Day, partsOf, today } from './dates'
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

const PLACEHOLDERS = { year: 'YYYY', month: 'MM', day: 'DD' }

interface DateFieldProps {
  id: string
  typed: Typed
  value: Day
  labels: Record<Segment, string>
  disabled: boolean
  invalid: boolean
  required: boolean
  describedBy?: string
  onType: (typed: Typed) => void
  onLeave: (segment: Segment, outside: boolean) => void
}

/** A part of a date for each of its numbers, which move on to the next one as they are full */
export function DateField({
  id,
  typed,
  value,
  labels,
  disabled,
  invalid,
  required,
  describedBy,
  onType,
  onLeave,
}: DateFieldProps) {
  const fieldRef = useRef<HTMLSpanElement>(null)
  const nextRef = useRef<Segment>(undefined)
  const goTo = (segment: Segment | undefined) =>
    fieldRef.current
      ?.querySelector<HTMLInputElement>(`[data-part="${segment}"]`)
      ?.focus()

  // Once what is typed is there: leaving a part reads it
  useBrowserLayoutEffect(() => {
    if (nextRef.current) goTo(nextRef.current)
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
      onType({ ...typed, [segment]: stepped(segment, text, step, start) })
    } else if (event.key === 'ArrowLeft' && selectionEnd === 0) {
      goTo(SEGMENTS[index - 1])
    } else if (event.key === 'ArrowRight' && selectionStart === text.length) {
      goTo(SEGMENTS[index + 1])
    } else if (event.key === 'Backspace' && !text) {
      goTo(SEGMENTS[index - 1])
    } else if (/^[-./ ]$/.test(event.key)) {
      if (text) goTo(SEGMENTS[index + 1])
    } else {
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
                  : 'var(--inputPlaceholder, light-dark(#A9A8AB, #CBCBCB))'
              }
              lineHeight="22px"
              styleOrder={1}
            >
              -
            </Box>
          )}
          <Input
            _focus={{
              bg: 'var(--primary20, light-dark(#614FC433, #7D6DD833))',
            }}
            _placeholder={{
              color: disabled
                ? 'inherit'
                : 'var(--inputPlaceholder, light-dark(#A9A8AB, #CBCBCB))',
              fontSize: ['14px', null, null, null, '15px'],
              opacity: 1,
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-label={labels[segment]}
            aria-required={required || undefined}
            autoComplete="off"
            bg="transparent"
            border="none"
            borderRadius="4px"
            boxSizing="border-box"
            className={clsx(pageFont, iosText)}
            color="inherit"
            data-part={segment}
            disabled={disabled}
            fontSize="inherit"
            // 11 is as wide as 28, so that the parts are as far apart
            fontVariantNumeric="tabular-nums"
            h="22px"
            id={segment === 'year' ? id : undefined}
            inputMode="numeric"
            letterSpacing="inherit"
            lineHeight="1.2"
            onBlur={(event) =>
              onLeave(segment, !fieldRef.current?.contains(event.relatedTarget))
            }
            onChange={(event) => {
              const text = digitsOf(segment, event.target.value)
              if (
                text.length === LENGTH[segment] &&
                text.length > typed[segment].length
              ) {
                nextRef.current = SEGMENTS[index + 1]
              }
              onType({ ...typed, [segment]: text })
            }}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => handleKeyDown(event, segment)}
            onPaste={(event) => {
              const date = pastedDate(event.clipboardData.getData('text'))
              if (!date) return
              event.preventDefault()
              onType(date)
            }}
            outline="none"
            p="0"
            placeholder={PLACEHOLDERS[segment]}
            styleOrder={1}
            textAlign="center"
            type="text"
            value={typed[segment]}
            w={{ year: '41px', month: '28px', day: '24px' }[segment]}
          />
        </Fragment>
      ))}
    </Box>
  )
}
