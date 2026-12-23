'use client'

import { Box, Button, Flex, keyframes } from '@devup-ui/react'
import { clsx } from 'clsx'
import { type ComponentProps, forwardRef } from 'react'

import type { SnackbarAction, SnackbarType } from '../../contexts/useSnackbar'
import {
  IconCircleAlert,
  IconCircleCheck,
  IconTriangleAlert,
} from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'

const enter = keyframes({
  from: { opacity: 0, transform: 'translateY(8px)' },
  to: { opacity: 1, transform: 'none' },
})
const leave = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })

const ICONS = {
  success: IconCircleCheck,
  error: IconCircleAlert,
  warning: IconTriangleAlert,
}

export interface SnackbarProps extends Omit<ComponentProps<'div'>, 'role'> {
  type?: SnackbarType
  /** A button after the message */
  action?: SnackbarAction
  classNames?: {
    icon?: string
    message?: string
    action?: string
  }
  colors?: {
    background?: string
    text?: string
    action?: string
    /** The circle of the icon */
    icon?: string
  }
}

/** The box of a snackbar. It fades itself, because a box fading around it would keep its blur from what is behind them both */
export const SnackbarCard = forwardRef<
  HTMLDivElement,
  SnackbarProps & { motion?: 'enter' | 'leave' }
>(function SnackbarCard(
  { type = 'success', action, children, classNames, colors, motion, ...props },
  ref,
) {
  const Icon = ICONS[type]
  return (
    <Flex
      ref={ref}
      _motionReduce={{ animation: 'none' }}
      alignItems="center"
      animation={
        motion === 'leave'
          ? `${leave} 150ms ease-in forwards`
          : motion === 'enter'
            ? `${enter} 200ms ease-out`
            : undefined
      }
      backdropFilter="blur(10px)"
      bg="var(--snackBg, light-dark(#1B1B21, #43434C))"
      borderRadius="10px"
      boxSizing="border-box"
      color="var(--snackText, #FFFFFF)"
      fontSize={['15px', null, null, null, '16px']}
      fontWeight="400"
      gap="13px"
      letterSpacing="-0.01em"
      lineHeight="24px"
      maxW="580px"
      pl="10px"
      pointerEvents={motion === 'leave' ? 'none' : 'auto'}
      pr={action ? ['10px', null, null, null, '12px'] : '20px'}
      py={['10px', null, null, null, '16px']}
      role={type === 'error' ? 'alert' : 'status'}
      styleOrder={1}
      styleVars={{
        snackBg: colors?.background,
        snackText: colors?.text,
        snackLink: colors?.action,
        snackIcon: colors?.icon,
      }}
      w="100%"
      {...props}
    >
      <Flex
        className={classNames?.icon}
        color={
          {
            success: 'var(--snackIcon, #54CBA7)',
            error: 'var(--snackIcon, #FA6F84)',
            warning: 'var(--snackIcon, #FEA92F)',
          }[type]
        }
        flexShrink="0"
        styleOrder={1}
      >
        <Icon size={20} />
      </Flex>
      <Box
        className={classNames?.message}
        flex="1"
        minW="0"
        overflowWrap="anywhere"
        styleOrder={1}
        whiteSpace="pre-line"
        // Korean goes to the next line between words
        wordBreak="keep-all"
      >
        {children}
      </Box>
      {action && (
        <Button
          // Room to press around the short text
          _before={{ content: '""', inset: '-8px', pos: 'absolute' }}
          _focusVisible={{
            outline:
              '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            outlineOffset: '4px',
          }}
          bg="transparent"
          border="none"
          borderRadius="2px"
          className={clsx(pageFont, classNames?.action)}
          color="var(--snackLink, #C3BBFF)"
          cursor="pointer"
          flexShrink="0"
          fontSize="14px"
          fontWeight="600"
          letterSpacing="-0.02em"
          lineHeight="1.2"
          onClick={action.onClick}
          p="0"
          pos="relative"
          styleOrder={1}
          type="button"
          whiteSpace="nowrap"
        >
          {action.label}
        </Button>
      )}
    </Flex>
  )
})
