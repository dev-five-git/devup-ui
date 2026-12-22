'use client'

import { Box, css, Flex, keyframes } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { mergeRefs } from '../../utils/dom'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Button } from '../Button'
import { IconCaution } from './IconCaution'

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
  /** Called by the cancel button and by Escape. Without it there is only the confirm button, which Escape stands for */
  onCancel?: () => void
  confirmLabel?: ReactNode
  cancelLabel?: ReactNode
  /** Above the title, a caution sign when left out; `null` for none */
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
    icon?: string
    /** What covers the page behind it */
    backdrop?: string
  }
}

/** Asks before something is done, or tells something that has to be read, in a modal `alertdialog` */
export const Confirm = forwardRef<HTMLDialogElement, ConfirmProps>(
  function Confirm({ open, ...props }, ref) {
    const [wasOpen, setWasOpen] = useState(open)
    const [leaving, setLeaving] = useState(false)

    // It stays on the screen, closed, for as long as it fades out
    if (wasOpen !== open) {
      setWasOpen(open)
      setLeaving(!open)
    }
    useEffect(() => {
      if (!leaving) return
      const timer = setTimeout(
        () => setLeaving(false),
        prefersReducedMotion() ? 0 : LEAVE,
      )
      return () => clearTimeout(timer)
    }, [leaving])

    if (!open && !leaving) return null
    return <Dialog ref={ref} {...props} leaving={leaving} />
  },
)

const stopPropagation = (event: Event) => event.stopPropagation()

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
    icon,
    classNames,
    colors,
    leaving,
    ...props
  },
  ref,
) {
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  const messageRef = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  const dismiss = onCancel ?? onConfirm

  useBrowserLayoutEffect(() => {
    const dialog = dialogRef.current
    const before = document.activeElement
    const { style } = document.documentElement
    const { overflow, paddingRight } = style
    // The page behind does not scroll, nor move into the place of its scrollbar
    const scrollbar = window.innerWidth - document.documentElement.clientWidth
    style.overflow = 'hidden'
    if (scrollbar > 0) style.paddingRight = `${scrollbar}px`
    // Scripts that scroll the page by hand would do so all the same
    dialog?.addEventListener('wheel', stopPropagation, { passive: true })
    dialog?.addEventListener('touchmove', stopPropagation, { passive: true })
    dialog?.showModal?.()
    firstRef.current?.focus()

    return () => {
      dialog?.close?.()
      dialog?.removeEventListener('wheel', stopPropagation)
      dialog?.removeEventListener('touchmove', stopPropagation)
      style.overflow = overflow
      style.paddingRight = paddingRight
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const message = messageRef.current
    if (!message) return
    const measure = () =>
      setScrolls(message.scrollHeight > message.clientHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(message)
    return () => observer.disconnect()
  }, [children])

  const button = css({
    flex: ['1 0 calc(50% - 5px)', null, null, null, '0 0 auto'],
    maxW: '100%',
    minH: '40px',
    minW: 'fit-content',
    px: ['16px', null, null, null, '40px'],
    styleOrder: 2,
  })

  return (
    <Box
      ref={mergeRefs(ref, dialogRef)}
      _backdrop={{
        _motionReduce: { animation: 'none' },
        animation: leaving
          ? `${fadeOut} 160ms ease-in forwards`
          : `${fadeIn} 200ms ease-out`,
        bg: 'var(--confirmBackdrop, #00000080)',
      }}
      _motionReduce={{ animation: 'none' }}
      animation={
        leaving
          ? `${dialogOut} 160ms ease-in forwards`
          : `${dialogIn} 200ms ease-out`
      }
      aria-describedby={children ? `${id}message` : undefined}
      aria-labelledby={`${id}title`}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #1E1E1E))"
      border="none"
      borderRadius="20px"
      boxShadow="0 4px 4px #0000001A"
      boxSizing="border-box"
      display="flex"
      flexDirection="column"
      gap={['30px', null, null, null, '40px']}
      h="fit-content"
      inset="0"
      m="auto"
      maxH="calc(100dvh - 32px)"
      maxW="calc(100vw - 32px)"
      onCancel={(event) => {
        // A file field in it has a cancel event of its own
        if (event.target !== event.currentTarget) return
        // It goes when its owner says so
        event.preventDefault()
        dismiss()
      }}
      onClose={(event) => {
        const { currentTarget: dialog, target } = event
        // Browsers close it themselves when Escape is pressed again and again
        if (target !== dialog || dialog.open || !dialog.isConnected) return
        dialog.showModal()
        dismiss()
      }}
      p={['20px 30px', null, null, null, '40px']}
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      role="alertdialog"
      styleOrder={1}
      styleVars={{
        containerBackground: colors?.background,
        title: colors?.title,
        text: colors?.text,
        primary: colors?.primary,
        confirmIcon: colors?.icon,
        confirmBackdrop: colors?.backdrop,
      }}
      w={['320px', null, null, null, '400px']}
      {...props}
    >
      <Flex
        alignItems={['center', null, null, null, 'flex-start']}
        flexDirection="column"
        gap="16px"
        minH="0"
        styleOrder={1}
      >
        {icon !== null && (
          <Flex
            className={classNames?.icon}
            color="var(--confirmIcon, #F3B238)"
            flexShrink="0"
            styleOrder={1}
          >
            {icon ?? <IconCaution />}
          </Flex>
        )}
        <Flex
          flexDirection="column"
          gap="8px"
          lineHeight="1.2"
          minH="0"
          overflowWrap="anywhere"
          styleOrder={1}
          textAlign={['center', null, null, null, 'left']}
          w="100%"
          whiteSpace="pre-line"
        >
          <Box
            className={classNames?.title}
            color="var(--title, light-dark(#1A1A1A, #FAFAFA))"
            flexShrink="0"
            fontSize={['15px', null, null, null, '16px']}
            fontWeight="700"
            id={`${id}title`}
            letterSpacing={['0', null, null, null, '-0.01em']}
            styleOrder={1}
          >
            {title}
          </Box>
          {children && (
            <Box
              ref={messageRef}
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
                outlineOffset: '4px',
              }}
              borderRadius="2px"
              className={classNames?.message}
              color="var(--text, light-dark(#272727, #F6F6F6))"
              fontSize={['14px', null, null, null, '15px']}
              fontWeight="400"
              id={`${id}message`}
              letterSpacing={['-0.02em', null, null, null, '-0.03em']}
              minH="0"
              overflowY="auto"
              overscrollBehavior="contain"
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
        gap="10px"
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
          colors={{ text: 'var(--primary, light-dark(#674DC7, #8163E1))' }}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </Flex>
    </Box>
  )
})
