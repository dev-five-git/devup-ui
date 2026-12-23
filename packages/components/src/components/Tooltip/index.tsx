'use client'

import { Box, Button, keyframes } from '@devup-ui/react'
import {
  type ComponentProps,
  forwardRef,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { elementRef, joinIds, loadedChild, mergeRefs } from '../../utils/dom'
import { IconX } from '../../utils/icons'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import {
  placeTooltip,
  restingPosition,
  type TooltipPlacement,
  type TooltipPosition,
  visibleArea,
} from './place'

export type { TooltipPlacement } from './place'

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const fadeOut = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })

/** Milliseconds a closed tooltip stays: its 100ms fade, which starts a frame late, and some to spare */
const FADE_OUT = 150

export interface TooltipProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'content' | 'role'
> {
  /** What the tooltip says; it becomes the description of the trigger */
  content: ReactNode
  /** The trigger: one focusable element, such as a button or a link */
  children: ReactElement<{ 'aria-describedby'?: string }>
  /** Which side of the trigger the tooltip appears on, and the edge it lines up with; it moves to where the screen has room */
  placement?: TooltipPlacement
  /** Whether the tooltip is shown, for a controlled tooltip */
  open?: boolean
  /** Whether the tooltip is shown at first, for an uncontrolled tooltip */
  defaultOpen?: boolean
  /** Called with the new state whenever the tooltip opens or closes */
  onOpenChange?: (open: boolean) => void
  /** Milliseconds the pointer rests on the trigger before the tooltip opens; focus and touch open it at once */
  openDelay?: number
  /** Milliseconds before the tooltip closes once the pointer leaves, so the pointer can move onto it */
  closeDelay?: number
  /** The accessible name of the close button small screens show */
  closeLabel?: string
  /** Never shows the tooltip */
  disabled?: boolean
  classNames?: {
    wrapper?: string
    close?: string
  }
  colors?: {
    background?: string
    text?: string
  }
}

/** A short description shown next to its trigger on hover, focus and touch, exposed as a `tooltip` */
export const Tooltip = forwardRef<HTMLDivElement, TooltipProps>(
  function Tooltip(
    {
      content,
      children,
      placement = 'top',
      open: openProp,
      defaultOpen = false,
      onOpenChange,
      openDelay = 100,
      closeDelay = 100,
      closeLabel = 'Close',
      disabled = false,
      classNames,
      colors,
      id: idProp,
      ...props
    },
    ref,
  ) {
    const child = loadedChild(children)
    const Trigger = child.type
    const generatedId = useId()
    const id = idProp ?? generatedId
    const [innerOpen, setInnerOpen] = useState(defaultOpen)
    const open = !disabled && (openProp ?? innerOpen)
    const [wasOpen, setWasOpen] = useState(open)
    const [closing, setClosing] = useState(false)
    const [position, setPosition] = useState<TooltipPosition>()
    const { side, align, shift } = position ?? restingPosition(placement)
    const wrapperRef = useRef<HTMLSpanElement>(null)
    const bubbleRef = useRef<HTMLDivElement>(null)
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

    const setOpen = (next: boolean) => {
      clearTimeout(timerRef.current)
      if (next === open) return
      setInnerOpen(next)
      onOpenChange?.(next)
    }
    const setOpenLater = (next: boolean, delay: number) => {
      clearTimeout(timerRef.current)
      if (next === open) return
      if (delay <= 0) setOpen(next)
      else timerRef.current = setTimeout(() => setOpen(next), delay)
    }

    // It stays on the screen, closed, for as long as it fades out
    if (wasOpen !== open) {
      setWasOpen(open)
      setClosing(!open)
    }
    useEffect(() => {
      if (!closing) return
      const timer = setTimeout(() => setClosing(false), FADE_OUT)
      return () => clearTimeout(timer)
    }, [closing])

    // Before it is painted, and again when the screen changes size
    useBrowserLayoutEffect(() => {
      const wrapper = wrapperRef.current
      const bubble = bubbleRef.current
      if (!open || !wrapper || !bubble) return
      const place = () => {
        // Without a layout there is nothing to measure
        if (!bubble.offsetWidth) return
        setPosition(
          placeTooltip(
            placement,
            wrapper.getBoundingClientRect(),
            { width: bubble.offsetWidth, height: bubble.offsetHeight },
            visibleArea(wrapper),
          ),
        )
      }
      place()
      window.addEventListener('resize', place)
      return () => window.removeEventListener('resize', place)
    }, [open, placement, content])

    useEffect(() => () => clearTimeout(timerRef.current), [])

    // Escape hides the tooltip wherever focus is, as the WAI-ARIA tooltip pattern
    // asks, and so does a press outside it, which is how touch dismisses it
    useEffect(() => {
      if (!open) return
      const close = () => {
        clearTimeout(timerRef.current)
        setInnerOpen(false)
        onOpenChange?.(false)
      }
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') close()
      }
      const handlePointerDown = (event: Event) => {
        if (!wrapperRef.current?.contains(event.target as Node)) close()
      }
      document.addEventListener('keydown', handleKeyDown)
      document.addEventListener('pointerdown', handlePointerDown)
      return () => {
        document.removeEventListener('keydown', handleKeyDown)
        document.removeEventListener('pointerdown', handlePointerDown)
      }
    }, [open, onOpenChange])

    return (
      <Box
        ref={wrapperRef}
        as="span"
        className={classNames?.wrapper}
        display="inline-flex"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
        }}
        onFocus={() => setOpen(true)}
        onMouseEnter={() => setOpenLater(true, openDelay)}
        onMouseLeave={() => setOpenLater(false, closeDelay)}
        onPointerUp={(event) => {
          if (event.pointerType === 'touch') setOpen(true)
        }}
        pos="relative"
        styleOrder={1}
        // A grid or a column would stretch it, moving the tooltip off the trigger
        w="fit-content"
      >
        <Trigger
          {...child.props}
          ref={elementRef(child)}
          aria-describedby={joinIds(
            child.props['aria-describedby'],
            !disabled && id,
          )}
        />
        {!disabled && (
          <Box
            ref={mergeRefs(ref, bubbleRef)}
            _after={{
              bg: 'var(--tooltipBackground, light-dark(#1B1B21, #43434C))',
              content: '""',
              pos: 'absolute',
            }}
            _motionReduce={{ animation: 'none' }}
            alignItems="flex-start"
            animation={`${fadeIn} 150ms ease-out`}
            backdropFilter="blur(10px)"
            bg="var(--tooltipBackground, light-dark(#1B1B21, #43434C))"
            borderRadius="4px"
            boxShadow="0 2px 3px #0000001A"
            boxSizing="border-box"
            color="var(--tooltipText, #FFFFFF)"
            data-align={align}
            data-closing={closing || undefined}
            data-side={side}
            display="flex"
            fontSize={['13px', null, null, null, '14px']}
            fontWeight="400"
            gap="8px"
            hidden={!open}
            letterSpacing="-0.03em"
            lineHeight="1.4"
            maxW="min(282px, calc(100vw - 16px))"
            overflowWrap="anywhere"
            pl="10px"
            pos="absolute"
            pr={['8px', null, null, null, '10px']}
            py="8px"
            selectors={{
              '&[hidden]:not([data-closing])': { display: 'none' },
              '&[data-closing]': {
                _motionReduce: { animation: 'none' },
                animation: `${fadeOut} 100ms ease-in`,
                opacity: 0,
                pointerEvents: 'none',
              },
              // The side it is on: a 6px arrow and a 4px gap away from the trigger
              '&[data-side=top]': { bottom: 'calc(100% + 10px)' },
              '&[data-side=bottom]': { top: 'calc(100% + 10px)' },
              '&[data-side=left]': { right: 'calc(100% + 10px)' },
              '&[data-side=right]': { left: 'calc(100% + 10px)' },
              '&[data-side=top]::after': {
                clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                h: '6px',
                top: '100%',
                w: '10px',
              },
              '&[data-side=bottom]::after': {
                bottom: '100%',
                clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
                h: '6px',
                w: '10px',
              },
              '&[data-side=left]::after': {
                clipPath: 'polygon(0 0, 100% 50%, 0 100%)',
                h: '10px',
                left: '100%',
                w: '6px',
              },
              '&[data-side=right]::after': {
                clipPath: 'polygon(100% 0, 100% 100%, 0 50%)',
                h: '10px',
                right: '100%',
                w: '6px',
              },
              // Centered on the trigger
              '&:is([data-side=top], [data-side=bottom])[data-align=center]': {
                left: '50%',
                transform: 'translateX(calc(-50% + var(--tooltipShift)))',
              },
              '&:is([data-side=left], [data-side=right])[data-align=center]': {
                top: '50%',
                transform: 'translateY(calc(-50% + var(--tooltipShift)))',
              },
              '&:is([data-side=top], [data-side=bottom])[data-align=center]::after':
                {
                  left: 'clamp(10px, calc(50% - 5px - var(--tooltipShift)), calc(100% - 20px))',
                },
              '&:is([data-side=left], [data-side=right])[data-align=center]::after':
                {
                  top: 'clamp(6px, calc(50% - 5px - var(--tooltipShift)), calc(100% - 16px))',
                },
              // Lined up with an edge of the trigger
              '&:is([data-side=top], [data-side=bottom])[data-align=start]': {
                left: '0',
                transform: 'translateX(var(--tooltipShift))',
              },
              '&:is([data-side=top], [data-side=bottom])[data-align=end]': {
                right: '0',
                transform: 'translateX(var(--tooltipShift))',
              },
              '&:is([data-side=left], [data-side=right])[data-align=start]': {
                top: '0',
                transform: 'translateY(var(--tooltipShift))',
              },
              '&:is([data-side=left], [data-side=right])[data-align=end]': {
                bottom: '0',
                transform: 'translateY(var(--tooltipShift))',
              },
              '&:is([data-side=top], [data-side=bottom])[data-align=start]::after':
                {
                  left: 'clamp(10px, calc(10px - var(--tooltipShift)), calc(100% - 20px))',
                },
              '&:is([data-side=top], [data-side=bottom])[data-align=end]::after':
                {
                  right:
                    'clamp(10px, calc(10px + var(--tooltipShift)), calc(100% - 20px))',
                },
              '&:is([data-side=left], [data-side=right])[data-align=start]::after':
                {
                  top: 'clamp(6px, calc(6px - var(--tooltipShift)), calc(100% - 16px))',
                },
              '&:is([data-side=left], [data-side=right])[data-align=end]::after':
                {
                  bottom:
                    'clamp(6px, calc(6px + var(--tooltipShift)), calc(100% - 16px))',
                },
            }}
            styleOrder={1}
            styleVars={{
              tooltipBackground: colors?.background,
              tooltipText: colors?.text,
              tooltipShift: `${shift}px`,
            }}
            w="max-content"
            // Korean goes to the next line between words
            wordBreak="keep-all"
            zIndex={10}
            {...props}
          >
            <Box as="span" id={id} role="tooltip" whiteSpace="pre-line">
              {content}
            </Box>
            <Button
              _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
              aria-label={closeLabel}
              bg="transparent"
              border="none"
              boxSize="16px"
              className={classNames?.close}
              color="inherit"
              cursor="pointer"
              display={['flex', null, null, null, 'none']}
              flexShrink="0"
              onClick={() => setOpen(false)}
              onMouseDown={(event) => event.preventDefault()}
              p="0"
              pos="relative"
              styleOrder={1}
              tabIndex={-1}
              type="button"
            >
              <IconX />
            </Button>
          </Box>
        )}
      </Box>
    )
  },
)
