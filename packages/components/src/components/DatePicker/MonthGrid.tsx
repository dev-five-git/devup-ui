import { Box } from '@devup-ui/react'
import { type KeyboardEvent, useRef } from 'react'

import { pageFont } from '../../utils/pageFont'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import type { Words } from './words'

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)
const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -3,
  ArrowDown: 3,
}

interface MonthGridProps {
  month: number
  label: string
  words: Words
  isAvailable: (month: number) => boolean
  onPick: (month: number) => void
}

/** The months of a year, which arrow keys move over */
export function MonthGrid({
  month,
  label,
  words,
  isAvailable,
  onPick,
}: MonthGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const focusOn = (index: number) =>
    (gridRef.current?.children[index] as HTMLElement | undefined)?.focus()

  useBrowserLayoutEffect(() => {
    focusOn(month - 1)
  }, [month])

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const index = [...event.currentTarget.children].indexOf(
      event.target as Element,
    )
    focusOn(index + step)
  }

  return (
    <Box
      ref={gridRef}
      alignContent="center"
      aria-label={label}
      boxSizing="border-box"
      display="grid"
      gap="12px"
      gridTemplateColumns="repeat(3, minmax(0, 1fr))"
      h="288px"
      onKeyDown={handleKeyDown}
      px="26px"
      role="listbox"
      styleOrder={1}
    >
      {MONTHS.map((value) => {
        const available = isAvailable(value)
        const chosen = value === month
        return (
          <Box
            key={value}
            _focusVisible={{
              outline:
                '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            }}
            _media={{
              '(hover: hover)': {
                _hover: available &&
                  !chosen && {
                    bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
                  },
              },
            }}
            aria-disabled={!available || undefined}
            aria-selected={chosen}
            as="button"
            bg={
              chosen
                ? 'var(--dateActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
                : 'transparent'
            }
            border="none"
            borderRadius="8px"
            className={pageFont}
            color={
              chosen
                ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                : available
                  ? 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                  : 'var(--inputDisabledText, light-dark(#93939B, #595963))'
            }
            cursor={available ? 'pointer' : 'not-allowed'}
            fontSize="16px"
            fontWeight={chosen ? 700 : 400}
            h="43px"
            letterSpacing="-0.01em"
            onClick={() => available && onPick(value)}
            p="0"
            role="option"
            styleOrder={1}
            tabIndex={chosen ? 0 : -1}
            type="button"
          >
            {words.month(value)}
          </Box>
        )
      })}
    </Box>
  )
}
