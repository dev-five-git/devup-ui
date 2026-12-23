import { Box, Flex } from '@devup-ui/react'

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
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:disabled)': {
              color: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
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
      color="var(--caption, light-dark(#595963, #D4D4D9))"
      cursor="pointer"
      disabled={disabled}
      display="flex"
      h="31px"
      justifyContent="center"
      onClick={onClick}
      p="0"
      styleOrder={1}
      type="button"
      w="36px"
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
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        }}
        _media={{
          '(hover: hover)': {
            _hover: !open && {
              bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
            },
          },
        }}
        alignItems="center"
        aria-expanded={open}
        aria-label={`${of === 'year' ? labels.year : labels.month}, ${text}`}
        as="button"
        bg={
          open
            ? 'var(--dateActive, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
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
        fontSize="16px"
        fontWeight="700"
        gap="4px"
        h="31px"
        letterSpacing="-0.01em"
        lineHeight="1.2"
        onClick={() => onView(open ? 'day' : of)}
        pl="8px"
        pr="4px"
        py="0"
        styleOrder={1}
        type="button"
        whiteSpace="nowrap"
      >
        {text}
        <IconChevronDown />
      </Box>
    )
  }

  return (
    <Flex
      alignItems="center"
      gap="14px"
      h="51px"
      justifyContent="center"
      styleOrder={1}
    >
      <MonthArrow
        disabled={view !== 'day' || !beside(-1)}
        label={labels.previousMonth}
        onClick={() => onTurn(-1)}
        to="previous"
      />
      {heading('year', year)}
      {heading('month', month)}
      <MonthArrow
        disabled={view !== 'day' || !beside(1)}
        label={labels.nextMonth}
        onClick={() => onTurn(1)}
        to="next"
      />
    </Flex>
  )
}
