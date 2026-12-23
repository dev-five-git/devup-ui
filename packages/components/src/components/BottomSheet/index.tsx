'use client'

import { Box, Button as DevupButton, Flex, keyframes } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  forwardRef,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react'

import { mergeRefs } from '../../utils/dom'
import {
  dismissEvents,
  useLeaving,
  useModal,
  useScrolls,
} from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { Button } from '../Button'
import { useDragToClose } from './useDragToClose'

const sheetIn = keyframes({
  from: { transform: 'translateY(100%)' },
  to: { transform: 'none' },
})
// From where it was dragged
const sheetOut = keyframes({
  from: { transform: 'translateY(var(--sheetDrag, 0px))' },
  to: { transform: 'translateY(100%)' },
})
const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
/** Milliseconds a closed sheet takes to go */
const LEAVE = 200

export interface BottomSheetOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

export interface BottomSheetProps extends Omit<
  ComponentProps<'dialog'>,
  'onCancel' | 'onClose' | 'onSelect' | 'open' | 'role' | 'title'
> {
  open: boolean
  /** Called by a press outside, Escape, the cancel text and the handle, which can be dragged down too */
  onClose: () => void
  /** Names the sheet; give it an `aria-label` without one */
  title?: ReactNode
  /** Things to pick one of, under what the sheet says */
  options?: BottomSheetOption[]
  /** The value of the option picked now */
  value?: string
  /** Called with the value of the option the user picks */
  onSelect?: (value: string) => void
  /** The button at the bottom */
  action?: {
    label: ReactNode
    onClick: () => void
  }
  /** The text at the very bottom that closes the sheet; there is none when left out */
  cancelLabel?: ReactNode
  /** The accessible name of the handle, which is a button that closes the sheet */
  handleLabel?: string
  classNames?: {
    handle?: string
    title?: string
    content?: string
    option?: string
    action?: string
    cancel?: string
  }
  colors?: {
    background?: string
    handle?: string
    title?: string
    text?: string
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    border?: string
    caption?: string
    optionBackground?: string
    selectedBackground?: string
    /** What covers the page behind it */
    backdrop?: string
  }
}

/** A modal sheet at the bottom of the screen, with something to read, a button or things to pick from */
export const BottomSheet = forwardRef<HTMLDialogElement, BottomSheetProps>(
  function BottomSheet({ open, ...props }, ref) {
    const leaving = useLeaving(open, LEAVE)

    if (!open && !leaving) return null
    return <Sheet ref={ref} {...props} leaving={leaving} />
  },
)

/** The sheet while it is on the screen */
const Sheet = forwardRef<
  HTMLDialogElement,
  Omit<BottomSheetProps, 'open'> & { leaving: boolean }
>(function Sheet(
  {
    onClose,
    title,
    children,
    options,
    value,
    onSelect,
    action,
    cancelLabel,
    handleLabel = 'Close',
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
  const contentRef = useRef<HTMLDivElement>(null)
  const pressedOutsideRef = useRef(false)
  const { dragged, handlers } = useDragToClose(dialogRef, onClose)
  const scrolls = useScrolls(contentRef, children)
  const inset = title || options ? '36px' : '20px'
  // Text needs more room under it than options, which have borders
  const endsInText = !!children && !options
  const buttons = !!(action || cancelLabel)

  // Opened again on its way out, it comes back to its place
  useEffect(() => {
    if (!leaving) dialogRef.current?.style.removeProperty('--sheetDrag')
  }, [leaving])

  useModal(dialogRef, (dialog) => {
    const picked =
      dialog.querySelector<HTMLElement>('[aria-current=true]') ??
      dialog.querySelector<HTMLElement>('[data-option]:not(:disabled)')
    ;(picked ?? dialog).focus()
  })

  return (
    <Box
      ref={mergeRefs(ref, dialogRef)}
      _backdrop={{
        _motionReduce: { animation: 'none' },
        animation: leaving
          ? `${fadeOut} 200ms ease-in forwards`
          : `${fadeIn} 240ms ease-out`,
        bg: 'var(--sheetBackdrop, #00000080)',
      }}
      _motionReduce={{ animation: 'none' }}
      animation={
        leaving
          ? `${sheetOut} 200ms ease-in forwards`
          : `${sheetIn} 240ms ease-out`
      }
      aria-describedby={children ? `${id}content` : undefined}
      aria-labelledby={title ? `${id}title` : undefined}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="none"
      borderRadius="30px 30px 0 0"
      boxShadow="0 -2px 4px light-dark(#0000001A, #FFFFFF1A)"
      boxSizing="border-box"
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      data-leaving={leaving || undefined}
      display="flex"
      flexDirection="column"
      h="fit-content"
      inset="auto 0 0"
      m="0 auto"
      maxH="calc(100dvh - 48px)"
      maxW="480px"
      onClick={(event: MouseEvent<HTMLDialogElement>) => {
        onClick?.(event)
        // A press that began in the sheet, such as one that selects text, may end outside
        if (pressedOutsideRef.current && isOutside(event)) onClose()
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        pressedOutsideRef.current = isOutside(event)
      }}
      outline="none"
      overflow="hidden"
      pb={
        endsInText && !buttons
          ? 'calc(24px + env(safe-area-inset-bottom))'
          : 'calc(10px + env(safe-area-inset-bottom))'
      }
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      pt="0"
      px="0"
      styleOrder={1}
      styleVars={{
        containerBackground: colors?.background,
        toggleBg: colors?.handle,
        title: colors?.title,
        text: colors?.text,
        primary: colors?.primary,
        primaryText: colors?.primaryText ?? colors?.primary,
        border: colors?.border,
        caption: colors?.caption,
        inputBackground: colors?.optionBackground,
        selectedBackground: colors?.selectedBackground,
        sheetBackdrop: colors?.backdrop,
      }}
      tabIndex={-1}
      transform="translateY(var(--sheetDrag, 0px))"
      w="100%"
      {...dismissEvents(onClose)}
      {...props}
    >
      {/* Dragging starts here alone; the content only scrolls */}
      <Box
        cursor="grab"
        flexShrink="0"
        minH="50px"
        pos="relative"
        styleOrder={1}
        touchAction="none"
        {...handlers}
      >
        <DevupButton
          _focusVisible={{
            outline:
              '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            outlineOffset: '-4px',
          }}
          aria-label={handleLabel}
          bg="transparent"
          border="none"
          borderRadius="12px"
          className={classNames?.handle}
          cursor="inherit"
          display="flex"
          h="32px"
          justifyContent="center"
          left="50%"
          onClick={() => {
            if (!dragged()) onClose()
          }}
          p="9px 16px 0"
          pos="absolute"
          styleOrder={1}
          top="0"
          transform="translateX(-50%)"
          type="button"
        >
          <Box
            as="span"
            bg="var(--toggleBg, light-dark(#93939B, #595963))"
            borderRadius="100px"
            display="block"
            h="4px"
            styleOrder={1}
            w="60px"
          />
        </DevupButton>
        {title && (
          <Box
            className={classNames?.title}
            color="var(--title, light-dark(#1B1B21, #FAFAFB))"
            fontSize="16px"
            fontWeight="700"
            id={`${id}title`}
            lineHeight="1.2"
            overflowWrap="anywhere"
            p="46px 36px 28px"
            styleOrder={1}
            textAlign="center"
            userSelect="none"
            // Korean goes to the next line between words
            wordBreak="keep-all"
          >
            {title}
          </Box>
        )}
      </Box>
      <Flex
        ref={contentRef}
        _focusVisible={{
          outline:
            '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          outlineOffset: '-2px',
        }}
        className={classNames?.content}
        flexDirection="column"
        fontSize="15px"
        gap="20px"
        letterSpacing="-0.01em"
        lineHeight="24px"
        minH="0"
        // Room for the focus ring of what is in it
        my="-2px"
        overflowWrap="anywhere"
        overflowY="auto"
        overscrollBehavior="contain"
        px={inset}
        py="2px"
        styleOrder={1}
        tabIndex={scrolls && !options ? 0 : undefined}
      >
        {children && (
          <Box id={`${id}content`} styleOrder={1} wordBreak="keep-all">
            {children}
          </Box>
        )}
        {options && (
          <Flex
            as="ul"
            flexDirection="column"
            gap="10px"
            listStyle="none"
            m="0"
            p="0"
            styleOrder={1}
          >
            {options.map((option) => (
              <li key={option.value}>
                <Option
                  className={classNames?.option}
                  disabled={option.disabled}
                  onClick={() => onSelect?.(option.value)}
                  selected={option.value === value}
                >
                  {option.label}
                </Option>
              </li>
            ))}
          </Flex>
        )}
      </Flex>
      {options && <Box flexShrink="0" h="8px" styleOrder={1} />}
      {buttons && (
        <Flex
          flexDirection="column"
          flexShrink="0"
          gap="10px"
          pt={endsInText ? '20px' : '10px'}
          px="20px"
          styleOrder={1}
        >
          {action && (
            <Button
              className={classNames?.action}
              onClick={action.onClick}
              size="lg"
              variant="primary"
            >
              {action.label}
            </Button>
          )}
          {cancelLabel && (
            <DevupButton
              _focusVisible={{
                outline:
                  '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
              }}
              bg="transparent"
              border="none"
              borderRadius="8px"
              className={clsx(pageFont, classNames?.cancel)}
              color="var(--caption, light-dark(#595963, #D4D4D9))"
              cursor="pointer"
              fontSize="14px"
              fontWeight="600"
              letterSpacing="-0.02em"
              lineHeight="1.2"
              minH="33px"
              onClick={onClose}
              p="8px 0"
              styleOrder={1}
              type="button"
            >
              {cancelLabel}
            </DevupButton>
          )}
        </Flex>
      )}
    </Box>
  )
})

/** Whether a press is on what covers the page, which belongs to the dialog */
function isOutside(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false
  const { bottom, left, right, top } =
    event.currentTarget.getBoundingClientRect()
  return (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  )
}

function Option({
  className,
  selected,
  ...props
}: ComponentProps<'button'> & { selected: boolean }) {
  return (
    <DevupButton
      _disabled={{
        color: 'var(--inputDisabledText, light-dark(#93939B, #595963))',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      aria-current={selected || undefined}
      bg={
        selected
          ? 'var(--selectedBackground, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))'
          : 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))'
      }
      border="1px solid"
      borderColor={
        selected
          ? 'var(--primary, light-dark(#634AF8, #7B6CFE))'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius="8px"
      boxSizing="border-box"
      className={clsx(pageFont, className)}
      color={
        selected
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      data-option=""
      display="block"
      fontSize={selected ? '16px' : '15px'}
      fontWeight={selected ? 700 : 400}
      letterSpacing={selected ? '0' : '-0.01em'}
      lineHeight="24px"
      minH="50px"
      p="12px 16px"
      styleOrder={1}
      type="button"
      w="100%"
      {...props}
    />
  )
}
