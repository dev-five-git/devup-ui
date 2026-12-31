'use client'

import {
  Box,
  Button as DevupButton,
  css,
  Flex,
  keyframes,
} from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react'

import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { IconCheck } from '../../utils/icons'
import { REDUCED_LEAVE } from '../../utils/leaveBehind'
import {
  dismissEvents,
  useLeaving,
  useModal,
  usePressOutside,
  useScrolls,
} from '../../utils/modal'
import { pageFont } from '../../utils/pageFont'
import { slimScrollbar, useScrollbar } from '../../utils/scrollbar'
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
/** Two buttons beside each other are as wide */
const half = () => css({ flex: 1, minW: '0', px: '4px', styleOrder: 2 })
/** Milliseconds a closed sheet takes to go */
const LEAVE = 200
/** How it goes, from where it was dragged */
const MOTION = {
  duration: LEAVE,
  from: { transform: 'translateY(var(--sheetDrag, 0px))' },
  to: { transform: 'translateY(100%)' },
}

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
  /** The text of the button before it, which closes the sheet; there is none when left out */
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
    const leaving = useLeaving(open, LEAVE, REDUCED_LEAVE)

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
  const scrollbarRef = useScrollbar()
  const pressEvents = usePressOutside(onClose, { onClick, onPointerDown })
  const { dragged, handlers } = useDragToClose(dialogRef, onClose)
  const scrolls = useScrolls(contentRef, children)

  // Opened again on its way out, it comes back to its place
  useEffect(() => {
    if (!leaving) dialogRef.current?.style.removeProperty('--sheetDrag')
  }, [leaving])

  useModal(
    dialogRef,
    (dialog) => {
      const picked =
        dialog.querySelector<HTMLElement>('[aria-current=true]') ??
        dialog.querySelector<HTMLElement>('[data-option]:not(:disabled)')
      ;(picked ?? dialog).focus()
    },
    leaving,
    MOTION,
  )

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
          ? `${fadeOut} 200ms ease-in forwards`
          : `${fadeIn} 240ms ease-out`,
        bg: 'var(--sheetBackdrop, #00000080)',
      }}
      _motionReduce={{
        animation: leaving
          ? `${fadeOut} 100ms linear forwards`
          : `${fadeIn} 100ms linear`,
      }}
      animation={
        leaving
          ? `${sheetOut} 200ms ease-in forwards`
          : `${sheetIn} 240ms ease-out`
      }
      aria-describedby={children ? `${id}content` : undefined}
      aria-labelledby={title ? `${id}title` : undefined}
      as="dialog"
      bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
      border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      borderBottom="none"
      borderRadius="16px 16px 0 0"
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
      outline="none"
      overflow="hidden"
      pb="calc(24px + env(safe-area-inset-bottom))"
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="fixed"
      pt="0"
      // The line around it is a part of the 24px, and what is in it has room for a ring around it
      px="0"
      styleOrder={1}
      styleVars={{
        containerBackground: colors?.background,
        sheetHandle: colors?.handle,
        title: colors?.title,
        text: colors?.text,
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        primaryText: colors?.primaryText ?? colors?.primary,
        // Those of the theme belong to its own `primary`
        primaryActive: colors?.primary && 'initial',
        primaryBg: colors?.primary && 'initial',
        primaryFocus: colors?.primary && 'initial',
        primaryHover: colors?.primary && 'initial',
        border: colors?.border,
        caption: colors?.caption,
        sheetOption: colors?.optionBackground,
        sheetSelected: colors?.selectedBackground,
        sheetBackdrop: colors?.backdrop,
      }}
      tabIndex={-1}
      transform="translateY(var(--sheetDrag, 0px))"
      w="100%"
      {...dismissEvents(onClose)}
      {...props}
      {...pressEvents}
    >
      {/* Dragging starts here alone; the content only scrolls */}
      <Box
        cursor="grab"
        flexShrink="0"
        minH="23px"
        pos="relative"
        styleOrder={1}
        touchAction="none"
        {...handlers}
      >
        <DevupButton
          _focusVisible={{
            boxShadow:
              'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
            // Shadows are not drawn in forced colors, where this one is
            outline: '2px solid transparent',
          }}
          aria-label={handleLabel}
          bg="transparent"
          border="none"
          borderRadius="8px"
          className={classNames?.handle}
          cursor="inherit"
          display="flex"
          // Larger to press than the 24px it takes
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
            bg="var(--sheetHandle, var(--border, light-dark(#D4D4D9, #595963)))"
            borderRadius="100px"
            display="block"
            h="4px"
            styleOrder={1}
            w="32px"
          />
        </DevupButton>
        {title && (
          <Box
            className={classNames?.title}
            color="var(--title, light-dark(#1B1B21, #FAFAFB))"
            fontSize="16px"
            fontWeight="600"
            id={`${id}title`}
            letterSpacing="-0.02em"
            lineHeight="24px"
            overflowWrap="anywhere"
            p="39px 23px 0"
            // Korean goes to the next line between words. Japanese has no spaces, and does between letters
            selectors={{
              '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
            }}
            styleOrder={1}
            userSelect="none"
            // Safari on iOS knows only the prefixed name
            WebkitUserSelect="none"
            wordBreak="keep-all"
          >
            {title}
          </Box>
        )}
      </Box>
      <Flex
        ref={mergeRefs(contentRef, scrollbarRef)}
        _focusVisible={{
          outline:
            '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
          outlineOffset: '-2px',
        }}
        className={clsx(slimScrollbar, classNames?.content)}
        flexDirection="column"
        fontSize="14px"
        gap="16px"
        letterSpacing="-0.02em"
        lineHeight="20px"
        mb="-4px"
        minH="0"
        // A text is a part of what the title says. Without 4px, which are room for the ring around what is in it
        mt={title && typeof children === 'string' ? '0' : '12px'}
        overflowWrap="anywhere"
        overflowY="auto"
        overscrollBehavior="contain"
        pl="23px"
        pr="calc(23px - 1px * var(--scrollbar, 0))"
        py="4px"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
        tabIndex={scrolls && !options ? 0 : undefined}
      >
        {children && (
          <Box
            color={
              title ? 'var(--caption, light-dark(#595963, #D4D4D9))' : 'inherit'
            }
            id={`${id}content`}
            selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
            styleOrder={1}
            wordBreak="keep-all"
          >
            {children}
          </Box>
        )}
        {options && (
          <Flex
            as="ul"
            flexDirection="column"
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
      {(action || cancelLabel) && (
        <Flex flexShrink="0" gap="8px" pt="16px" px="23px" styleOrder={1}>
          {cancelLabel && (
            <Button
              className={clsx(half(), classNames?.cancel)}
              onClick={onClose}
              size="lg"
            >
              {cancelLabel}
            </Button>
          )}
          {action && (
            <Button
              className={clsx(half(), classNames?.action)}
              onClick={action.onClick}
              size="lg"
              variant="primary"
            >
              {action.label}
            </Button>
          )}
        </Flex>
      )}
    </Box>
  )
})

function Option({
  children,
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
        boxShadow:
          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
      }}
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:disabled)': !selected && {
              bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
            },
          },
        },
      }}
      alignItems="center"
      aria-current={selected || undefined}
      bg={
        selected
          ? 'var(--sheetSelected, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
          : 'var(--sheetOption, transparent)'
      }
      border="none"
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
      display="flex"
      fontSize="14px"
      fontWeight={selected ? 600 : 400}
      gap="8px"
      letterSpacing="-0.02em"
      lineHeight="20px"
      minH="48px"
      p="8px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      textAlign="left"
      type="button"
      w="100%"
      {...props}
    >
      <Box as="span" flex="1" minW="0" styleOrder={1}>
        {children}
      </Box>
      {selected && (
        <IconCheck
          className={css({
            color:
              'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))',
          })}
        />
      )}
    </DevupButton>
  )
}
