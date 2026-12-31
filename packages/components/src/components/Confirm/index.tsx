'use client'

import { Box, Center, css, Flex, keyframes } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useId,
  useRef,
} from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { IconInfo, IconTrash2 } from '../../utils/icons'
import { REDUCED_LEAVE } from '../../utils/leaveBehind'
import {
  dismissEvents,
  useLeaving,
  useModal,
  usePressOutside,
  useScrolls,
} from '../../utils/modal'
import { slimScrollbar, useScrollbar } from '../../utils/scrollbar'
import { Button } from '../Button'

const dialogIn = keyframes({
  from: { opacity: 0, transform: 'scale(0.96)' },
  to: { opacity: 1, transform: 'none' },
})
const dialogOut = keyframes({
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: 'scale(0.96)' },
})
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
/** Milliseconds a closed dialog takes to go */
const LEAVE = 160
/** How it goes */
const MOTION = {
  duration: LEAVE,
  from: { opacity: 1, transform: 'none' },
  to: { opacity: 0, transform: 'scale(0.96)' },
}

export interface ConfirmProps extends Omit<
  ComponentProps<'dialog'>,
  'onCancel' | 'onClose' | 'open' | 'role' | 'title'
> {
  open: boolean
  /** The question, which names the dialog */
  title: ReactNode
  /** More about it, which describes the dialog */
  children?: ReactNode
  onConfirm: () => void
  /** Called by the cancel button, a press outside and Escape. Without it there is only the confirm button, which the other two stand for */
  onCancel?: () => void
  confirmLabel?: ReactNode
  cancelLabel?: ReactNode
  /** Makes the confirm button red, for what cannot be undone, with a trash can above the title */
  danger?: boolean
  /** Above the title, in a circle: a sign when left out, and `null` for none */
  icon?: ReactNode
  classNames?: {
    icon?: string
    title?: string
    message?: string
    buttons?: string
  }
  colors?: {
    background?: string
    title?: string
    text?: string
    primary?: string
    /** The button of one with `danger`, and its icon */
    error?: string
    icon?: string
    /** The circle around the icon. A light `icon` without it */
    iconBackground?: string
    /** What covers the page behind it */
    backdrop?: string
  }
}

/** Asks before something is done, or tells something that has to be read, in a modal `alertdialog` */
export const Confirm = forwardRef<HTMLDialogElement, ConfirmProps>(
  function Confirm({ open, ...props }, ref) {
    const leaving = useLeaving(open, LEAVE, REDUCED_LEAVE)

    if (!open && !leaving) return null
    return <Dialog ref={ref} {...props} leaving={leaving} />
  },
)

/** The dialog while it is on the screen: it opens as it mounts and closes as it goes */
const Dialog = forwardRef<
  HTMLDialogElement,
  Omit<ConfirmProps, 'open'> & { leaving: boolean }
>(function Dialog(
  {
    title,
    children,
    onConfirm,
    onCancel,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
    icon,
    classNames,
    colors,
    leaving,
    onClick,
    onPointerDown,
    ...props
  },
  ref,
) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  const messageRef = useRef<HTMLDivElement>(null)
  const scrollbarRef = useScrollbar()
  const dismiss = onCancel ?? onConfirm
  const pressEvents = usePressOutside(dismiss, { onClick, onPointerDown })

  useModal(dialogRef, () => firstRef.current?.focus(), leaving, MOTION)
  const scrolls = useScrolls(messageRef, children)

  // 48px tall on a phone, where they share the row
  const button = css({
    flex: ['1 0 calc(50% - 4px)', null, null, null, '0 0 auto'],
    fontSize: ['16px', null, null, null, '14px'],
    lineHeight: ['24px', null, null, null, '20px'],
    maxW: '100%',
    minW: 'fit-content',
    px: ['23px', null, null, null, '15px'],
    py: ['11px', null, null, null, '9px'],
    styleOrder: 2,
  })

  return (
    <Box
      ref={mergeRefs(ref, dialogRef)}
      _backdrop={{
        _motionReduce: {
          animation: leaving
            ? `${fadeOut} 100ms linear forwards`
            : `${fadeIn} 100ms linear`,
        },
        animation: leaving
          ? `${fadeOut} 160ms ease-in forwards`
          : `${fadeIn} 200ms ease-out`,
        bg: 'var(--confirmBackdrop, #00000080)',
      }}
      _motionReduce={{
        animation: leaving
          ? `${fadeOut} 100ms linear forwards`
          : `${fadeIn} 100ms linear`,
      }}
      animation={
        leaving
          ? `${dialogOut} 160ms ease-in forwards`
          : `${dialogIn} 200ms ease-out`
      }
      aria-describedby={children ? `${id}message` : undefined}
      aria-labelledby={`${id}title`}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      borderRadius="16px"
      boxShadow="0 16px 48px light-dark(#1010151F, #00000080)"
      boxSizing="border-box"
      display="flex"
      flexDirection="column"
      gap="24px"
      h="fit-content"
      inset="0"
      m="auto"
      maxH="calc(100dvh - 32px)"
      maxW="calc(100vw - 32px)"
      p="23px"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      role="alertdialog"
      styleOrder={1}
      styleVars={{
        containerBackground: colors?.background,
        title: colors?.title,
        text: colors?.text,
        caption: colors?.text,
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        // Those of the theme belong to its own `primary`
        primaryActive: colors?.primary && 'initial',
        primaryFocus: colors?.primary && 'initial',
        primaryHover: colors?.primary && 'initial',
        error: colors?.error,
        errorSolid: colors?.error,
        confirmIcon: colors?.icon,
        confirmIconBg:
          colors?.iconBackground ??
          (colors?.icon &&
            'color-mix(in srgb, var(--confirmIcon) 10%, transparent)'),
        confirmBackdrop: colors?.backdrop,
      }}
      w={['320px', null, null, null, '400px']}
      {...dismissEvents(dismiss)}
      {...props}
      {...pressEvents}
    >
      <Flex
        alignItems={['center', null, null, null, 'flex-start']}
        flexDirection="column"
        gap="16px"
        minH="0"
        styleOrder={1}
      >
        {icon !== null && (
          <Center
            bg={
              danger
                ? 'var(--confirmIconBg, light-dark(#FEF3F3, #F138632E))'
                : 'var(--confirmIconBg, light-dark(#F1F7FF, #2E8AF42E))'
            }
            borderRadius="50%"
            boxSize="40px"
            className={classNames?.icon}
            color={
              danger
                ? 'var(--confirmIcon, var(--error, light-dark(#DB0F50, #FA6F84)))'
                : 'var(--confirmIcon, light-dark(#005DB6, #65A7FA))'
            }
            flexShrink="0"
            styleOrder={1}
          >
            {icon ??
              (danger ? <IconTrash2 size={20} /> : <IconInfo size={20} />)}
          </Center>
        )}
        <Flex
          flexDirection="column"
          gap="4px"
          letterSpacing="-0.02em"
          minH="0"
          overflowWrap="anywhere"
          // Korean goes to the next line between words. Japanese has no spaces, and does between letters
          selectors={{
            '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
          }}
          styleOrder={1}
          textAlign={['center', null, null, null, 'left']}
          w="100%"
          whiteSpace="pre-line"
          wordBreak="keep-all"
        >
          <Box
            className={classNames?.title}
            color="var(--title, light-dark(#1B1B21, #FAFAFB))"
            flexShrink="0"
            fontSize="16px"
            fontWeight="600"
            id={`${id}title`}
            lineHeight="24px"
            styleOrder={1}
          >
            {title}
          </Box>
          {children && (
            <Box
              ref={mergeRefs(messageRef, scrollbarRef)}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                outlineOffset: '4px',
              }}
              borderRadius="2px"
              className={clsx(slimScrollbar, classNames?.message)}
              color="var(--caption, light-dark(#595963, #D4D4D9))"
              fontSize="14px"
              fontWeight="400"
              id={`${id}message`}
              lineHeight="20px"
              minH="0"
              // A scrollbar is in the room beside the text
              mr="-12px"
              overflowY="auto"
              overscrollBehavior="contain"
              pr="max(0px, calc(12px - 1px * var(--scrollbar, 0)))"
              styleOrder={1}
              // Keys scroll what has focus, and not every browser gives it to what scrolls
              tabIndex={scrolls ? 0 : undefined}
            >
              {children}
            </Box>
          )}
        </Flex>
      </Flex>
      {/* Labels too long for one row stack, with confirm above */}
      <Flex
        className={classNames?.buttons}
        flexShrink="0"
        flexWrap="wrap-reverse"
        gap="8px"
        justifyContent="flex-end"
        styleOrder={1}
      >
        {onCancel && (
          <Button ref={firstRef} className={button} onClick={onCancel}>
            {cancelLabel}
          </Button>
        )}
        <Button
          ref={onCancel ? undefined : firstRef}
          className={button}
          danger={danger}
          onClick={onConfirm}
          variant="primary"
        >
          {confirmLabel}
        </Button>
      </Flex>
    </Box>
  )
})
