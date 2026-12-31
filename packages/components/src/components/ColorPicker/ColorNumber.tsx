import { Box, css, Flex, Input } from '@devup-ui/react'
import { forwardRef, type MouseEvent, useId, useRef, useState } from 'react'

import { clsx } from '../../utils/clsx'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { frame } from './frame'

const STEPS: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 }

interface ColorNumberProps {
  label: string
  value: number
  most: number
  /** Whether it is one of a hundred, which a sign after it tells at all times */
  percent?: boolean
  /** Whether it is beside a bar, and as wide as the last one of three below it */
  beside?: boolean
  onNumber: (value: number) => void
  /** Takes the code of a whole color that is pasted */
  onCode: (text: string) => void
  /** Moves on, as a comma asks for */
  onNext?: () => void
}

/**
 * A number of a color, which counts as it is typed. Not a `spinbutton`, though the arrows step it:
 * iOS has that as something to swipe on, and VoiceOver does not type in it
 */
export const ColorNumber = forwardRef<HTMLInputElement, ColorNumberProps>(
  function ColorNumber(
    {
      label,
      value,
      most,
      percent = false,
      beside = false,
      onNumber,
      onCode,
      onNext,
    },
    ref,
  ) {
    const [draft, setDraft] = useState<string>()
    // What it goes back to where it is left with nothing
    const beforeRef = useRef(value)
    const signId = useId()
    const text = draft ?? String(value)

    return (
      // A press beside the number is one on it
      <Flex
        // As wide as the last of three: beside the 64px of a format, and 8px on both sides of its bar
        _supports={{
          '(-webkit-touch-callout: none)': {
            w: beside && 'calc((100% - 84px) / 3)',
          },
        }}
        alignItems="center"
        as="label"
        className={clsx(frame, iosText)}
        cursor="text"
        flex={beside ? 'none' : '1'}
        fontSize="14px"
        justifyContent="center"
        lineHeight="20px"
        minW="0"
        onMouseDown={(event: MouseEvent<HTMLLabelElement>) => {
          const { control } = event.currentTarget
          if (control === document.activeElement) return
          // It would put the caret into the number, all of which another one takes the place of
          event.preventDefault()
          // It is in sight, or it would not be pressed
          control?.focus({ preventScroll: true })
        }}
        px="3px"
        styleOrder={1}
        w={beside && 'calc((100% - 80px) / 3)'}
      >
        <Box
          // As wide as the number, with room for the caret behind it
          _after={{
            content: 'attr(data-text)',
            pr: '2px',
            visibility: 'hidden',
            whiteSpace: 'pre',
          }}
          as="span"
          data-text={text}
          display="block"
          // The middle is that of the number
          ml={!percent && '2px'}
          pos="relative"
          styleOrder={1}
        >
          <Input
            ref={ref}
            aria-describedby={percent ? signId : undefined}
            aria-label={label}
            autoComplete="off"
            bg="transparent"
            border="none"
            boxSizing="border-box"
            className={clsx(pageFont, iosText)}
            color="inherit"
            fontSize="inherit"
            inputMode="numeric"
            inset="0"
            letterSpacing="inherit"
            lineHeight="20px"
            minW="0"
            onBlur={() => setDraft(undefined)}
            onChange={(event) => {
              const typed = event.target.value
              const digits = typed.replace(/\D/g, '').slice(0, 3)
              setDraft(digits)
              onNumber(
                digits ? Math.min(Number(digits), most) : beforeRef.current,
              )
              if (/[\s,]/.test(typed)) onNext?.()
            }}
            onFocus={(event) => {
              beforeRef.current = value
              event.target.select()
            }}
            onKeyDown={(event) => {
              const step = STEPS[event.key]
              if (step) {
                event.preventDefault()
                setDraft(undefined)
                const next = value + step * (event.shiftKey ? 10 : 1)
                onNumber(Math.min(Math.max(next, 0), most))
              }
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              // It ends a number here, and does not send a form
              event.preventDefault()
              setDraft(undefined)
              beforeRef.current = value
            }}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData('text')
              // A number alone is typed
              if (/^\s*\d+\s*%?\s*$/.test(pasted)) return
              event.preventDefault()
              setDraft(undefined)
              onCode(pasted)
            }}
            outline="none"
            p="0"
            pos="absolute"
            spellCheck={false}
            styleOrder={1}
            type="text"
            value={text}
            w="100%"
          />
        </Box>
        {percent && (
          <span className={css({ ml: '-2px', styleOrder: 1 })} id={signId}>
            %
          </span>
        )}
      </Flex>
    )
  },
)
