import { Box } from '@devup-ui/react'
import type { ComponentProps, ReactNode } from 'react'

import { clsx } from '../../utils/clsx'
import { IconChevronDown } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'

interface FoldButtonProps extends ComponentProps<'button'> {
  open: boolean
}

/** Unfolds what is under it */
export function FoldButton({
  open,
  className,
  children,
  ...props
}: FoldButtonProps) {
  return (
    <Box
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, #7B6CFE)',
        outlineOffset: '-2px',
      }}
      alignItems="center"
      aria-expanded={open}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="4px"
      className={clsx(pageFont, className)}
      color="inherit"
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight="600"
      gap="8px"
      justifyContent="space-between"
      letterSpacing="-0.02em"
      lineHeight="20px"
      m="0"
      minH="56px"
      px="0"
      py="10px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      textAlign="left"
      type="button"
      w="100%"
      {...props}
    >
      {children}
      <Box
        _motionReduce={{ transition: 'none' }}
        as="span"
        color="var(--footerBody, #D4D4D9)"
        display="flex"
        flexShrink="0"
        styleOrder={1}
        transform={open ? 'rotate(180deg)' : 'none'}
        transition={
          open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
        }
      >
        <IconChevronDown />
      </Box>
    </Box>
  )
}

interface FoldProps {
  id: string
  open: boolean
  /** Whether it is open where there is 1280px or more, whatever its button says */
  wide?: boolean
  children: ReactNode
}

export function Fold({ id, open, wide = false, children }: FoldProps) {
  return (
    <Box
      _container={{
        '(min-width: 1280px)': wide && {
          gridTemplateRows: '1fr',
          visibility: 'visible',
        },
      }}
      _motionReduce={{ transition: 'none' }}
      display="grid"
      gridTemplateColumns="minmax(0, 1fr)"
      gridTemplateRows={open ? '1fr' : '0fr'}
      id={id}
      styleOrder={1}
      transition={
        open
          ? 'grid-template-rows 200ms ease-out, visibility 200ms'
          : 'grid-template-rows 150ms ease-in, visibility 150ms'
      }
      // Keeps what is folded from keys and screen readers
      visibility={open ? 'visible' : 'hidden'}
    >
      <Box
        // Lines around a link with focus show there too
        _container={{ '(min-width: 1280px)': wide && { overflow: 'visible' } }}
        minH="0"
        overflow="hidden"
        styleOrder={1}
      >
        {children}
      </Box>
    </Box>
  )
}
