import { Box, Flex } from '@devup-ui/react'

import { pageFont } from '../../utils/pageFont'
import { IconChevron } from './IconChevron'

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
        color: 'var(--inputDisabledText, light-dark(#D6D7DE, #373737))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:disabled)': {
              color: 'var(--text, light-dark(#272727, #F6F6F6))',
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
      color="var(--caption, #787878)"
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
      <IconChevron to={to} />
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
              bg: 'var(--primaryBackground, var(--primaryBg, light-dark(#F4F3FA, #F4F3FA0D)))',
            },
          },
        }}
        alignItems="center"
        aria-expanded={open}
        aria-label={`${of === 'year' ? labels.year : labels.month}, ${text}`}
        as="button"
        bg={
          open
            ? 'var(--dateActive, var(--secondary, light-dark(#E3E0F2, #272331)))'
            : 'transparent'
        }
        border="none"
        borderRadius="8px"
        className={pageFont}
        color={
          open
            ? 'var(--primary, light-dark(#674DC7, #8163E1))'
            : 'var(--text, light-dark(#272727, #F6F6F6))'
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
        <IconChevron to="down" />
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
