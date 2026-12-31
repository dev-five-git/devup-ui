import {
  type ComponentProps,
  type MouseEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'

import { leaveBehind, type LeaveMotion } from './leaveBehind'
import { prefersReducedMotion } from './prefersReducedMotion'
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect'

/** Whether what was open is still on its way out, for the milliseconds its motion takes, or `reduced` where motion is */
export function useLeaving(
  open: boolean,
  duration: number,
  reduced = 0,
): boolean {
  const [wasOpen, setWasOpen] = useState(open)
  const [leaving, setLeaving] = useState(false)

  if (wasOpen !== open) {
    setWasOpen(open)
    setLeaving(!open)
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(
      () => setLeaving(false),
      prefersReducedMotion() ? reduced : duration,
    )
    return () => clearTimeout(timer)
  }, [duration, leaving, reduced])

  return leaving
}

const stopPropagation = (event: Event) => event.stopPropagation()

/**
 * Opens a dialog as a modal while its component is mounted. The page behind it does not scroll, and
 * focus, which `focus` moves into the dialog, goes back where it was. Taken away while it is open or
 * still `leaving`, it goes with `motion` all the same.
 */
export function useModal(
  dialogRef: RefObject<HTMLDialogElement | null>,
  focus: (dialog: HTMLDialogElement) => void,
  leaving: boolean,
  motion: LeaveMotion,
): void {
  const focusRef = useRef(focus)
  const motionRef = useRef(motion)
  /** When it began to go */
  const leftAtRef = useRef<number>(undefined)

  useBrowserLayoutEffect(() => {
    leftAtRef.current = leaving ? performance.now() : undefined
  }, [leaving])

  useBrowserLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const before = document.activeElement
    const { style } = document.documentElement
    const { overflow, paddingRight } = style
    // The page does not move into the place of its scrollbar either. `scrollbar-gutter` may keep
    // that place, which `clientWidth` does not tell
    const width = document.documentElement.offsetWidth
    style.overflow = 'hidden'
    const scrollbar = document.documentElement.offsetWidth - width
    if (scrollbar > 0) style.paddingRight = `${scrollbar}px`
    // Scripts that scroll the page by hand would do so all the same
    dialog.addEventListener('wheel', stopPropagation, { passive: true })
    dialog.addEventListener('touchmove', stopPropagation, { passive: true })
    dialog.showModal?.()
    focusRef.current(dialog)

    return () => {
      const leftAt = leftAtRef.current
      leaveBehind(
        dialog,
        motionRef.current,
        leftAt === undefined ? undefined : performance.now() - leftAt,
      )
      dialog.close?.()
      dialog.removeEventListener('wheel', stopPropagation)
      dialog.removeEventListener('touchmove', stopPropagation)
      style.overflow = overflow
      style.paddingRight = paddingRight
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [dialogRef])
}

/** The events of a dialog that ask to close it. It goes when its owner says so */
export function dismissEvents(
  dismiss: () => void,
): Pick<ComponentProps<'dialog'>, 'onCancel' | 'onClose'> {
  return {
    onCancel: (event) => {
      // A file field in it has a cancel event of its own
      if (event.target !== event.currentTarget) return
      event.preventDefault()
      dismiss()
    },
    onClose: (event) => {
      const { currentTarget: dialog, target } = event
      // Browsers close it themselves when Escape is pressed again and again
      if (target !== dialog || dialog.open || !dialog.isConnected) return
      dialog.showModal()
      dismiss()
    },
  }
}

type PressEvents = Pick<ComponentProps<'dialog'>, 'onClick' | 'onPointerDown'>

/** The events of a dialog that a press on what covers the page closes, along with those it is given */
export function usePressOutside(
  dismiss: () => void,
  { onClick, onPointerDown }: PressEvents,
): PressEvents {
  const beganOutsideRef = useRef(false)

  return {
    onClick: (event) => {
      onClick?.(event)
      // A press that began in the dialog, such as one that selects text, may end outside. The second
      // one of a double click is still of what opened the dialog
      if (beganOutsideRef.current && isOutside(event) && event.detail < 2)
        dismiss()
    },
    onPointerDown: (event) => {
      onPointerDown?.(event)
      beganOutsideRef.current = isOutside(event)
    },
  }
}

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

/** Whether an element has more in it than it shows, so that it scrolls and has to take focus for keys to scroll it */
export function useScrolls(
  ref: RefObject<HTMLElement | null>,
  content: unknown,
): boolean {
  const [scrolls, setScrolls] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () =>
      setScrolls(element.scrollHeight > element.clientHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [content, ref])

  return scrolls
}
