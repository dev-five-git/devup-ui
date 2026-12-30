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
  /** Whether months are as large as a finger needs, and take the place of the days */
  touch: boolean
  onPick: (month: number) => void
}

/** The months of a year, which arrow keys move over */
export function MonthGrid({
  month,
  label,
  words,
  isAvailable,
  touch,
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
      gap="8px 4px"
      gridTemplateColumns="repeat(3, minmax(0, 1fr))"
      h={touch ? '288px' : 'auto'}
      onKeyDown={handleKeyDown}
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
              boxShadow:
                'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // Shadows are not drawn in forced colors, where this one is
              outline: '2px solid transparent',
            }}
            _media={{
              '(hover: hover)': {
                _hover: available &&
                  !chosen && {
                    bg: 'var(--dateHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
                  },
              },
            }}
            aria-disabled={!available || undefined}
            aria-selected={chosen}
            as="button"
            bg={
              chosen
                ? 'var(--dateActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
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
            fontSize="14px"
            fontWeight={chosen ? 600 : 400}
            h={touch ? '48px' : '40px'}
            letterSpacing="-0.02em"
            lineHeight="20px"
            onClick={() => available && onPick(value)}
            p="0"
            role="option"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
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
