'use client'

import { Box, Button, Center, Flex, Text } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'

export interface SnackbarProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'role'
> {
  /** Whether the snackbar is shown */
  open: boolean
  /** What the snackbar says */
  message: ReactNode
  /** `success` and `error` add an icon; `error` is announced at once as an `alert` */
  variant?: 'default' | 'success' | 'error'
  /** A short action next to the message, such as an Undo button */
  action?: ReactNode
  /** Called when the snackbar asks to close: after `duration`, on Escape, or from the close button */
  onClose?: () => void
  /** Milliseconds before `onClose` is called; `null` keeps it open. Paused while hovered or focused */
  duration?: number | null
  /** Shows a close button; it needs `onClose` */
  showClose?: boolean
  /** The accessible name of the close button */
  closeLabel?: string
  classNames?: {
    snackbar?: string
    icon?: string
    message?: string
    action?: string
    close?: string
  }
  colors?: {
    background?: string
    text?: string
    action?: string
    success?: string
    error?: string
  }
}

/** A short message at the bottom of the screen, announced politely as a `status` or at once as an `alert` */
export const Snackbar = forwardRef<HTMLDivElement, SnackbarProps>(
  function Snackbar(
    {
      open,
      message,
      variant = 'default',
      action,
      onClose,
      duration = 4000,
      showClose = false,
      closeLabel = 'Close',
      classNames,
      colors,
      ...props
    },
    ref,
  ) {
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)
    const onCloseRef = useRef(onClose)
    useEffect(() => {
      onCloseRef.current = onClose
    })

    // The time runs again from the start once the pointer and focus leave
    const paused = hovered || focused
    useEffect(() => {
      if (!open || duration === null || paused) return
      const timer = setTimeout(() => onCloseRef.current?.(), duration)
      return () => clearTimeout(timer)
    }, [open, duration, paused, message])

    return (
      // The live region stays in the page so that what appears in it is announced
      <Box
        ref={ref}
        bottom="24px"
        left="50%"
        maxW="calc(100vw - 32px)"
        pos="fixed"
        role={variant === 'error' ? 'alert' : 'status'}
        styleOrder={1}
        styleVars={{
          snackbarBackground: colors?.background,
          snackbarText: colors?.text,
          snackbarAction: colors?.action,
          snackbarSuccess: colors?.success,
          snackbarError: colors?.error,
        }}
        transform="translateX(-50%)"
        w="max-content"
        zIndex={1000}
        {...props}
      >
        {open && (
          <Flex
            alignItems="center"
            bg="var(--snackbarBackground, light-dark(#29292CE6, #47474AE6))"
            borderRadius="8px"
            boxShadow="0 4px 16px #00000033"
            className={classNames?.snackbar}
            color="var(--snackbarText, #FFFFFF)"
            data-variant={variant}
            gap="12px"
            minW="min(320px, calc(100vw - 32px))"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setFocused(false)
              }
            }}
            onFocus={() => setFocused(true)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !onClose) return
              event.stopPropagation()
              onClose()
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            px="16px"
            py="12px"
            styleOrder={1}
          >
            {variant !== 'default' && (
              <Center
                aria-hidden
                className={classNames?.icon}
                color={
                  variant === 'success'
                    ? 'var(--snackbarSuccess, light-dark(#2CA353, #4CAF50))'
                    : 'var(--snackbarError, light-dark(#D52B2E, #FF5B5E))'
                }
                flexShrink="0"
                styleOrder={1}
              >
                {variant === 'success' ? <SuccessIcon /> : <ErrorIcon />}
              </Center>
            )}
            <Text
              className={classNames?.message}
              flex="1"
              fontSize="14px"
              letterSpacing="-0.02em"
              lineHeight="1.4"
              styleOrder={1}
            >
              {message}
            </Text>
            {action && (
              <Box
                className={classNames?.action}
                color="var(--snackbarAction, light-dark(#B2B0EF, #A290E7))"
                flexShrink="0"
                fontSize="14px"
                fontWeight="700"
                styleOrder={1}
              >
                {action}
              </Box>
            )}
            {showClose && onClose && (
              <Button
                _focusVisible={{ outline: '2px solid currentColor' }}
                _hover={{ opacity: 1 }}
                alignItems="center"
                aria-label={closeLabel}
                bg="transparent"
                border="none"
                borderRadius="4px"
                className={classNames?.close}
                color="inherit"
                cursor="pointer"
                display="flex"
                flexShrink="0"
                onClick={onClose}
                opacity="0.6"
                p="2px"
                styleOrder={1}
                type="button"
              >
                <CloseIcon />
              </Button>
            )}
          </Flex>
        )}
      </Box>
    )
  },
)

function SuccessIcon() {
  return (
    <svg fill="none" height="24" viewBox="0 0 24 24" width="24">
      <circle cx="12" cy="12" fill="currentColor" r="10" />
      <path
        d="M7.5 12.5l3 3 6-6.5"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  )
}

function ErrorIcon() {
  return (
    <svg fill="none" height="24" viewBox="0 0 24 24" width="24">
      <circle cx="12" cy="12" fill="currentColor" r="10" />
      <path
        d="M9 9l6 6M15 9l-6 6"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg aria-hidden fill="none" height="20" viewBox="0 0 20 20" width="20">
      <path
        d="M15 5L5 15M5 5l10 10"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  )
}
