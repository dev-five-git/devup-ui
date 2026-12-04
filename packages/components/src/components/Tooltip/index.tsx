'use client'

import { Box } from '@devup-ui/react'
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

import { elementRef, joinIds } from '../../utils/dom'

type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right'

export interface TooltipProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'content' | 'role'
> {
  /** What the tooltip says; it becomes the description of the trigger */
  content: ReactNode
  /** The trigger: one focusable element, such as a button or a link */
  children: ReactElement<{ 'aria-describedby'?: string }>
  /** Which side of the trigger the tooltip appears on */
  placement?: TooltipPlacement
  /** Whether the tooltip is shown, for a controlled tooltip */
  open?: boolean
  /** Whether the tooltip is shown at first, for an uncontrolled tooltip */
  defaultOpen?: boolean
  /** Called with the new state whenever the tooltip opens or closes */
  onOpenChange?: (open: boolean) => void
  /** Milliseconds the pointer rests on the trigger before the tooltip opens; focus opens it at once */
  openDelay?: number
  /** Milliseconds before the tooltip closes once the pointer leaves, so the pointer can move onto it */
  closeDelay?: number
  /** Never shows the tooltip */
  disabled?: boolean
  classNames?: {
    wrapper?: string
  }
  colors?: {
    background?: string
    text?: string
  }
}

const BACKGROUND = 'var(--tooltipBackground, light-dark(#3A3A3C, #F6F6F6))'

/** A short description shown next to its trigger on hover and focus, exposed as a `tooltip` */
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
      disabled = false,
      classNames,
      colors,
      id: idProp,
      ...props
    },
    ref,
  ) {
    const Trigger = children.type
    const generatedId = useId()
    const id = idProp ?? generatedId
    const [innerOpen, setInnerOpen] = useState(defaultOpen)
    const open = !disabled && (openProp ?? innerOpen)
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

    const setOpen = (next: boolean) => {
      clearTimeout(timerRef.current)
      if (next === open) return
      setInnerOpen(next)
      onOpenChange?.(next)
    }
    const setOpenLater = (next: boolean, delay: number) => {
      clearTimeout(timerRef.current)
      if (delay <= 0) setOpen(next)
      else timerRef.current = setTimeout(() => setOpen(next), delay)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    // Escape hides the tooltip wherever focus is, as the WAI-ARIA tooltip pattern asks
    useEffect(() => {
      if (!open) return
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        clearTimeout(timerRef.current)
        setInnerOpen(false)
        onOpenChange?.(false)
      }
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }, [open, onOpenChange])

    return (
      <Box
        as="span"
        className={classNames?.wrapper}
        display="inline-flex"
        onBlur={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onMouseEnter={() => setOpenLater(true, openDelay)}
        onMouseLeave={() => setOpenLater(false, closeDelay)}
        pos="relative"
        styleOrder={1}
      >
        <Trigger
          {...children.props}
          ref={elementRef(children)}
          aria-describedby={joinIds(
            children.props['aria-describedby'],
            !disabled && id,
          )}
        />
        {!disabled && (
          <Box
            ref={ref}
            _after={{
              border: '6px solid transparent',
              content: '""',
              pos: 'absolute',
            }}
            bg={BACKGROUND}
            borderRadius="8px"
            boxShadow="0 2px 8px #0000001F"
            color="var(--tooltipText, light-dark(#FFFFFF, #272727))"
            data-placement={placement}
            fontSize="14px"
            hidden={!open}
            id={id}
            lineHeight="1.4"
            maxW="240px"
            pos="absolute"
            px="12px"
            py="8px"
            role="tooltip"
            selectors={{
              '&[data-placement=top]': {
                bottom: 'calc(100% + 8px)',
                left: '50%',
                transform: 'translateX(-50%)',
              },
              '&[data-placement=top]::after': {
                borderTopColor: BACKGROUND,
                left: '50%',
                top: '100%',
                transform: 'translateX(-50%)',
              },
              '&[data-placement=bottom]': {
                left: '50%',
                top: 'calc(100% + 8px)',
                transform: 'translateX(-50%)',
              },
              '&[data-placement=bottom]::after': {
                borderBottomColor: BACKGROUND,
                bottom: '100%',
                left: '50%',
                transform: 'translateX(-50%)',
              },
              '&[data-placement=left]': {
                right: 'calc(100% + 8px)',
                top: '50%',
                transform: 'translateY(-50%)',
              },
              '&[data-placement=left]::after': {
                borderLeftColor: BACKGROUND,
                left: '100%',
                top: '50%',
                transform: 'translateY(-50%)',
              },
              '&[data-placement=right]': {
                left: 'calc(100% + 8px)',
                top: '50%',
                transform: 'translateY(-50%)',
              },
              '&[data-placement=right]::after': {
                borderRightColor: BACKGROUND,
                right: '100%',
                top: '50%',
                transform: 'translateY(-50%)',
              },
            }}
            styleOrder={1}
            styleVars={{
              tooltipBackground: colors?.background,
              tooltipText: colors?.text,
            }}
            w="max-content"
            zIndex={10}
            {...props}
          >
            {content}
          </Box>
        )}
      </Box>
    )
  },
)
