'use client'

import { Box, Flex, keyframes } from '@devup-ui/react'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  SnackbarContext,
  type SnackbarOptions,
} from '../../contexts/useSnackbar'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Snackbar, type SnackbarProps } from '.'

const enter = keyframes({
  from: { opacity: 0, transform: 'translateY(8px)' },
  to: { opacity: 1, transform: 'none' },
})
const leave = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
/** Milliseconds a closed snackbar takes to fade */
const LEAVE = 150

export interface SnackbarProviderProps {
  children?: ReactNode
  /** Milliseconds a snackbar stays */
  duration?: number
  /** Milliseconds a snackbar with a button stays */
  actionDuration?: number
  /** The most snackbars shown at once; the oldest goes for one more */
  max?: number
  /** The accessible name of the place they show in */
  label?: string
  /** For the place they show in, which has the font of the page and not of what is around the button */
  className?: string
  colors?: SnackbarProps['colors']
}

interface Item extends SnackbarOptions {
  id: string
  leaving: boolean
}

/** Shows what `useSnackbar` is given below it, stacked at the bottom of the screen with the newest last. It goes around the app, where nothing holds the stack back */
export function SnackbarProvider({
  children,
  duration = 4000,
  actionDuration = 8000,
  max = 5,
  label = 'Notifications',
  className,
  colors,
}: SnackbarProviderProps) {
  const [items, setItems] = useState<Item[]>([])
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const placeRef = useRef<HTMLDivElement>(null)
  const countRef = useRef(0)
  /** Where the items were before the change being made */
  const topsRef = useRef<Map<string, number>>(undefined)
  /** What had focus before it came in here */
  const returnRef = useRef<Element | null>(null)

  const change = useCallback((next: (items: Item[]) => Item[]) => {
    topsRef.current ??= new Map(
      elements(placeRef.current).map((element) => [
        idOf(element),
        element.getBoundingClientRect().top,
      ]),
    )
    setItems(next)
  }, [])

  // The others slide to their new places, from where they are painted now
  useBrowserLayoutEffect(() => {
    const tops = topsRef.current
    topsRef.current = undefined
    if (!tops || prefersReducedMotion()) return
    for (const element of elements(placeRef.current)) {
      const from = tops.get(idOf(element))
      if (from === undefined) continue
      for (const motion of element.getAnimations?.() ?? []) motion.cancel()
      const distance = from - element.getBoundingClientRect().top
      if (!distance) continue
      element.animate?.(
        { transform: [`translateY(${distance}px)`, 'none'] },
        { duration: 200, easing: 'ease-out' },
      )
    }
  }, [items])

  const close = useCallback(
    (id: string) => {
      const element = elements(placeRef.current).find(
        (candidate) => idOf(candidate) === id,
      )
      // Focus would be lost with the button that has it
      if (element?.contains(document.activeElement)) {
        const back = returnRef.current
        if (back instanceof HTMLElement && back.isConnected) {
          back.focus({ preventScroll: true })
        } else (document.activeElement as HTMLElement).blur()
      }
      // No event tells that the pointer left what is gone
      if (element?.matches(':hover')) setHovered(false)
      change((now) =>
        now.map((item) => (item.id === id ? { ...item, leaving: true } : item)),
      )
    },
    [change],
  )
  const remove = useCallback(
    (id: string) => change((now) => now.filter((item) => item.id !== id)),
    [change],
  )
  const show = useCallback(
    (options: SnackbarOptions) => {
      const id = `snackbar-${++countRef.current}`
      change((now) => {
        const staying = now.filter((item) => !item.leaving)
        const over = staying.slice(0, Math.max(staying.length + 1 - max, 0))
        return [
          ...now.map((item) =>
            over.includes(item) ? { ...item, leaving: true } : item,
          ),
          { ...options, id, leaving: false },
        ]
      })
      return id
    },
    [change, max],
  )
  const context = useMemo(() => ({ show, close }), [show, close])

  return (
    <SnackbarContext.Provider value={context}>
      {children}
      {/* It is there before what it says, or that may not be read out */}
      <Flex
        ref={placeRef}
        alignItems={['center', null, null, null, 'flex-end']}
        aria-label={items.length ? label : undefined}
        aria-live="polite"
        aria-relevant="additions"
        bottom={[
          'calc(16px + env(safe-area-inset-bottom))',
          null,
          null,
          null,
          '30px',
        ]}
        className={className}
        flexDirection="column"
        gap="10px"
        left={['16px', null, null, null, 'auto']}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocused(false)
          }
        }}
        onFocus={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            returnRef.current = event.relatedTarget
          }
          setFocused(true)
        }}
        onPointerLeave={() => setHovered(false)}
        onPointerOver={() => setHovered(true)}
        pointerEvents="none"
        pos="fixed"
        right={['16px', null, null, null, '30px']}
        role={items.length ? 'region' : undefined}
        styleOrder={1}
        w={['auto', null, null, null, '580px']}
        zIndex={1000}
      >
        {items.map((item) => (
          <Shown
            key={item.id}
            {...item}
            colors={colors}
            duration={
              item.duration === undefined
                ? item.action
                  ? actionDuration
                  : duration
                : item.duration
            }
            onClose={close}
            onGone={remove}
            paused={hovered || focused}
          />
        ))}
      </Flex>
    </SnackbarContext.Provider>
  )
}

function elements(place: HTMLElement | null) {
  return [...(place?.children ?? [])] as HTMLElement[]
}

function idOf(element: HTMLElement) {
  return element.dataset.snackbar ?? ''
}

/** A snackbar on the screen, and the time it has left */
function Shown({
  id,
  type,
  message,
  action,
  colors,
  duration,
  leaving,
  onClose,
  onGone,
  paused,
}: Item & {
  colors: SnackbarProps['colors']
  duration: number | null
  onClose: (id: string) => void
  onGone: (id: string) => void
  paused: boolean
}) {
  const leftRef = useRef(duration ?? Number.POSITIVE_INFINITY)

  useEffect(() => {
    if (leaving) {
      const timer = setTimeout(
        () => onGone(id),
        prefersReducedMotion() ? 0 : LEAVE,
      )
      return () => clearTimeout(timer)
    }
    if (paused || !Number.isFinite(leftRef.current)) return
    const start = Date.now()
    const timer = setTimeout(() => onClose(id), leftRef.current)
    return () => {
      clearTimeout(timer)
      leftRef.current -= Date.now() - start
    }
  }, [id, leaving, onClose, onGone, paused])

  return (
    <Box data-snackbar={id} maxW="580px" styleOrder={1} w="100%">
      <Box
        _motionReduce={{ animation: 'none' }}
        animation={
          leaving
            ? `${leave} 150ms ease-in forwards`
            : `${enter} 200ms ease-out`
        }
        pointerEvents={leaving ? 'none' : 'auto'}
        styleOrder={1}
      >
        <Snackbar
          action={
            action && {
              label: action.label,
              onClick: () => {
                action.onClick()
                onClose(id)
              },
            }
          }
          colors={colors}
          type={type}
        >
          {message}
        </Snackbar>
      </Box>
    </Box>
  )
}
