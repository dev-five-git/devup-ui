'use client'

import { Box, Center, Flex, Text } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react'

import { Button } from '../Button'

export interface ConfirmProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'role' | 'title'
> {
  /** Whether the dialog is shown */
  open: boolean
  /** The question, which names the dialog */
  title: ReactNode
  /** More about what happens, which describes the dialog */
  description?: ReactNode
  /** Called when the user confirms */
  onConfirm: () => void
  /** Called when the user cancels, with the cancel button or Escape */
  onCancel: () => void
  confirmText?: string
  cancelText?: string
  /** Colors the confirm button as a destructive action */
  danger?: boolean
  /** The icon above the title; a warning sign by default, `null` for none */
  icon?: ReactNode
  classNames?: {
    overlay?: string
    icon?: string
    title?: string
    description?: string
    actions?: string
  }
  colors?: {
    background?: string
    title?: string
    description?: string
    overlay?: string
    icon?: string
    primary?: string
  }
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** A modal `alertdialog` that asks the user to confirm or cancel an action */
export const Confirm = forwardRef<HTMLDivElement, ConfirmProps>(
  function Confirm(
    {
      open,
      title,
      description,
      onConfirm,
      onCancel,
      confirmText = 'Confirm',
      cancelText = 'Cancel',
      danger = false,
      icon = <WarningIcon />,
      classNames,
      colors,
      onKeyDown,
      id: idProp,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    // The id of the dialog, when given, names its title and description
    const id = idProp ?? generatedId
    const titleId = `${id}-title`
    const descriptionId = `${id}-description`
    const cancelRef = useRef<HTMLButtonElement>(null)

    // Focus starts on Cancel, the safe choice, and goes back where it was once closed
    useEffect(() => {
      if (!open) return
      const previous = document.activeElement as HTMLElement | null
      cancelRef.current?.focus()
      return () => previous?.focus()
    }, [open])

    if (!open) return null

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if (event.key !== 'Tab') return
      // Tab cycles inside the dialog, as a modal dialog keeps focus in itself
      const focusable = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
      )
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    return (
      <Center
        bg="var(--confirmOverlay, #00000066)"
        className={classNames?.overlay}
        inset="0"
        p="16px"
        pos="fixed"
        styleOrder={1}
        styleVars={{
          confirmOverlay: colors?.overlay,
          confirmBackground: colors?.background,
          confirmTitle: colors?.title,
          confirmDescription: colors?.description,
          confirmIcon: colors?.icon,
          primary: colors?.primary,
        }}
        zIndex={1000}
      >
        <Box
          ref={ref}
          aria-describedby={description ? descriptionId : undefined}
          aria-labelledby={titleId}
          aria-modal="true"
          bg="var(--confirmBackground, light-dark(#FFFFFF, #2E2E2E))"
          border="1px solid light-dark(#E4E4E4, #434343)"
          borderRadius="16px"
          boxShadow="0 8px 32px #00000033"
          boxSizing="border-box"
          id={id}
          maxW="100%"
          onKeyDown={handleKeyDown}
          p="28px 24px 24px"
          role="alertdialog"
          styleOrder={1}
          w="400px"
          {...props}
        >
          {icon !== null && (
            <Center
              aria-hidden
              boxSize="32px"
              className={classNames?.icon}
              color="var(--confirmIcon, light-dark(#F2A93B, #F5B851))"
              mb="16px"
              styleOrder={1}
            >
              {icon}
            </Center>
          )}
          <Text
            as="h2"
            className={classNames?.title}
            color="var(--confirmTitle, light-dark(#272727, #F6F6F6))"
            fontSize="18px"
            fontWeight="700"
            id={titleId}
            letterSpacing="-0.02em"
            lineHeight="1.4"
            m="0"
            styleOrder={1}
          >
            {title}
          </Text>
          {description && (
            <Text
              as="p"
              className={classNames?.description}
              color="var(--confirmDescription, light-dark(#787878, #A9A8AB))"
              fontSize="15px"
              id={descriptionId}
              letterSpacing="-0.01em"
              lineHeight="1.5"
              m="8px 0 0"
              styleOrder={1}
            >
              {description}
            </Text>
          )}
          <Flex
            className={classNames?.actions}
            gap="8px"
            justifyContent="flex-end"
            mt="24px"
            styleOrder={1}
          >
            <Button ref={cancelRef} onClick={onCancel}>
              {cancelText}
            </Button>
            <Button
              colors={
                danger ? { primary: 'light-dark(#D52B2E, #FF5B5E)' } : undefined
              }
              data-danger={danger || undefined}
              onClick={onConfirm}
              variant="primary"
            >
              {confirmText}
            </Button>
          </Flex>
        </Box>
      </Center>
    )
  },
)

function WarningIcon() {
  return (
    <svg fill="none" height="32" viewBox="0 0 32 32" width="32">
      <circle cx="16" cy="16" fill="currentColor" r="14" />
      <path
        d="M16 9v9"
        stroke="#FFFFFF"
        strokeLinecap="round"
        strokeWidth="3"
      />
      <circle cx="16" cy="22.5" fill="#FFFFFF" r="1.75" />
    </svg>
  )
}
