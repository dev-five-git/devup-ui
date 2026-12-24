import {
  type FocusEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'

import { useLeaving } from './modal'
import { type PopupPlace, usePopupPlace } from './usePopupPlace'

/** Milliseconds a closed popup takes to go */
const LEAVE = 150
/** Pixels between a field and its popup */
export const POPUP_GAP = 4

const hasMouse = () =>
  !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

export interface FieldPopupState {
  open: boolean
  /** Whether it opened beside what is typed, and left focus in the field */
  beside: boolean
  /** Whether it is on its way out */
  leaving: boolean
  /** Whether there was no mouse as it opened; a tablet can get one */
  touch: boolean
  /** How often it opened, which tells one opening from another */
  count: number
  place: PopupPlace
  /** Around the field and its popup */
  rootRef: RefObject<HTMLDivElement | null>
  /** What the popup is under, or over */
  fieldRef: RefObject<HTMLDivElement | null>
  /** Opens it, and has focus back as it closes */
  buttonRef: RefObject<HTMLButtonElement | null>
  popupRef: RefObject<HTMLDivElement | null>
  toggle: () => void
  /**
   * Opens it for someone who presses or types in the field, and goes on there. Not without a mouse, as a keyboard on the
   * screen takes its room, nor for a key after Escape closed it, until the field is pressed or left
   */
  openBeside: (by: 'press' | 'key') => void
  /** Closes one that is beside what is typed, so that Tab does not go through it */
  closeBeside: () => void
  closeToButton: () => void
  /** Of what is around the field and its popup: focus elsewhere closes it */
  handleBlur: (event: FocusEvent) => void
}

/** A popup that a button of a field opens, and that a press or focus elsewhere closes */
export function useFieldPopup(disabled: boolean): FieldPopupState {
  const rootRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const dismissedRef = useRef(false)
  const [opened, setOpened] = useState({
    beside: false,
    count: 0,
    open: false,
    touch: false,
  })
  // Closed for good, not until it is enabled again
  if (disabled && opened.open) setOpened({ ...opened, open: false })
  const open = opened.open && !disabled
  const leaving = useLeaving(open, LEAVE)
  const { beside } = opened
  const show = (besideField: boolean) =>
    setOpened({
      beside: besideField,
      count: opened.count + 1,
      open: true,
      touch: !hasMouse(),
    })
  const close = () => setOpened((current) => ({ ...current, open: false }))
  const place = usePopupPlace({
    fieldRef,
    gap: POPUP_GAP,
    maxHeight: Number.POSITIVE_INFINITY,
    onLost: close,
    open,
    popupRef,
  })

  useEffect(() => {
    if (!open) return
    const pressedAway = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const target = event.target as Node
      // The page has focus after a press on what takes none
      if (target !== document.body && !rootRef.current?.contains(target)) return
      // A dialog around it stays open
      event.preventDefault()
      event.stopPropagation()
      close()
      const typing =
        beside &&
        target !== document.body &&
        !popupRef.current?.contains(target)
      dismissedRef.current = typing
      if (!typing) buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', pressedAway)
    // Before what is around it hears of the key
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', pressedAway)
      document.removeEventListener('keydown', escape, true)
    }
  }, [beside, open])

  return {
    open,
    beside,
    leaving,
    touch: opened.touch,
    count: opened.count,
    place,
    rootRef,
    fieldRef,
    buttonRef,
    popupRef,
    toggle: () => (open ? close() : show(false)),
    openBeside: (by) => {
      if (by === 'press') dismissedRef.current = false
      if (!open && !disabled && !dismissedRef.current && hasMouse()) show(true)
    },
    closeBeside: () => {
      if (beside) close()
    },
    closeToButton: () => {
      close()
      buttonRef.current?.focus()
    },
    handleBlur: ({ currentTarget, relatedTarget }) => {
      if (currentTarget.contains(relatedTarget)) return
      dismissedRef.current = false
      if (open && relatedTarget) close()
    },
  }
}
