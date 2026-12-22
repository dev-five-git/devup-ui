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

export interface FieldPopupState {
  open: boolean
  /** Whether it is on its way out */
  leaving: boolean
  /** Whether there was no mouse as it opened; a tablet can get one */
  touch: boolean
  /** How often it opened, which tells one opening from another */
  count: number
  place: PopupPlace
  /** Around the field and its popup */
  rootRef: RefObject<HTMLDivElement | null>
  fieldRef: RefObject<HTMLDivElement | null>
  /** Opens it, and has focus back as it closes */
  buttonRef: RefObject<HTMLButtonElement | null>
  popupRef: RefObject<HTMLDivElement | null>
  toggle: () => void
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
  const [opened, setOpened] = useState({ count: 0, open: false, touch: false })
  // Closed for good, not until it is enabled again
  if (disabled && opened.open) setOpened({ ...opened, open: false })
  const open = opened.open && !disabled
  const leaving = useLeaving(open, LEAVE)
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
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', pressedAway)
    // Before what is around it hears of the key
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', pressedAway)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return {
    open,
    leaving,
    touch: opened.touch,
    count: opened.count,
    place,
    rootRef,
    fieldRef,
    buttonRef,
    popupRef,
    toggle: () =>
      open
        ? close()
        : setOpened({
            count: opened.count + 1,
            open: true,
            touch: !window.matchMedia?.('(hover: hover) and (pointer: fine)')
              .matches,
          }),
    closeToButton: () => {
      close()
      buttonRef.current?.focus()
    },
    handleBlur: ({ currentTarget, relatedTarget }) => {
      if (open && relatedTarget && !currentTarget.contains(relatedTarget)) {
        close()
      }
    },
  }
}
