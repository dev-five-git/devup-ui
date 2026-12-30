import { Box, css, Flex } from '@devup-ui/react'

import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
} from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'

interface MonthArrowProps {
  to: 'previous' | 'next'
  label: string
  disabled: boolean
  onClick: () => void
}

/** Turns the calendar to the month before or after */
export function MonthArrow({ to, label, disabled, onClick }: MonthArrowProps) {
  return (
    <Box
      _disabled={{
        color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        boxShadow:
          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:disabled)': {
              bg: 'var(--dateHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
            },
          },
        },
      }}
      alignItems="center"
      aria-label={label}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      boxSize="32px"
      color="var(--inputIcon, light-dark(#75757F, #93939B))"
      cursor="pointer"
      disabled={disabled}
      display="flex"
      flexShrink="0"
      justifyContent="center"
      onClick={onClick}
      p="0"
      styleOrder={1}
      type="button"
    >
      {to === 'previous' ? <IconChevronLeft /> : <IconChevronRight />}
    </Box>
  )
}

/** What a calendar shows: the days of a month, or the years or the months there are */
export type CalendarView = 'day' | 'year' | 'month'

interface CalendarHeadProps {
  view: CalendarView
  /** The year and the month it is at, as they are written */
  year: string
  month: string
  labels: Record<'previousMonth' | 'nextMonth' | 'year' | 'month', string>
  /** Whether there are days in the month some months away */
  beside: (count: -1 | 1) => boolean
  onTurn: (count: -1 | 1) => void
  onView: (view: CalendarView) => void
}

/** The year and the month of a calendar, which open lists of them, between arrows to the months beside it */
export function CalendarHead({
  view,
  year,
  month,
  labels,
  beside,
  onTurn,
  onView,
}: CalendarHeadProps) {
  const heading = (of: 'year' | 'month', text: string) => {
    const open = view === of
    return (
      <Box
        _focusVisible={{
          boxShadow:
            'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          // Shadows are not drawn in forced colors, where this one is
          outline: '2px solid transparent',
        }}
        _media={{
          '(hover: hover)': {
            _hover: !open && {
              bg: 'var(--dateHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
            },
          },
        }}
        alignItems="center"
        aria-expanded={open}
        aria-label={`${of === 'year' ? labels.year : labels.month}, ${text}`}
        as="button"
        bg={
          open
            ? 'var(--dateActive, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
            : 'transparent'
        }
        border="none"
        borderRadius="8px"
        className={pageFont}
        color={
          open
            ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
            : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
        }
        cursor="pointer"
        display="flex"
        fontSize="14px"
        fontWeight="600"
        gap="4px"
        h="32px"
        letterSpacing="-0.02em"
        lineHeight="20px"
        onClick={() => onView(open ? 'day' : of)}
        pl="8px"
        pr="4px"
        py="0"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
        type="button"
        whiteSpace="nowrap"
      >
        {text}
        <IconChevronDown
          className={css({
            color: open
              ? 'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))'
              : 'var(--inputIcon, light-dark(#75757F, #93939B))',
            transform: open ? 'rotate(180deg)' : 'none',
          })}
        />
      </Box>
    )
  }

  return (
    <Flex alignItems="center" justifyContent="space-between" styleOrder={1}>
      <MonthArrow
        disabled={view !== 'day' || !beside(-1)}
        label={labels.previousMonth}
        onClick={() => onTurn(-1)}
        to="previous"
      />
      <Flex styleOrder={1}>
        {heading('year', year)}
        {heading('month', month)}
      </Flex>
      <MonthArrow
        disabled={view !== 'day' || !beside(1)}
        label={labels.nextMonth}
        onClick={() => onTurn(1)}
        to="next"
      />
    </Flex>
  )
}
