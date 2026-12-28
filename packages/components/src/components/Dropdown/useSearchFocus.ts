import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
} from 'react'

import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'

interface SearchFocusOptions {
  enabled: boolean
  open: boolean
  close: () => void
  /** Around the button and the popup */
  rootRef: RefObject<HTMLElement | null>
  buttonRef: RefObject<HTMLElement | null>
}

/** Where the focus of a field goes that has another one in its popup: into that as it opens, and back as it closes */
export function useSearchFocus({
  enabled,
  open,
  close,
  rootRef,
  buttonRef,
}: SearchFocusOptions) {
  const inputRef = useRef<HTMLInputElement>(null)
  // The keyboard of a phone would cover the list before it is seen, so a finger presses the field for it
  const byFingerRef = useRef(false)
  /** Whether something else is given the focus */
  const goesRef = useRef(false)
  const closeRef = useRef(close)
  useBrowserLayoutEffect(() => {
    closeRef.current = close
  })

  useBrowserLayoutEffect(() => {
    const input = inputRef.current
    if (!enabled || !input) return
    if (open) {
      goesRef.current = false
      if (!byFingerRef.current) input.focus({ preventScroll: true })
      return
    }
    const { activeElement, body } = document
    if (goesRef.current || (activeElement !== input && activeElement !== body))
      return
    buttonRef.current?.focus({ preventScroll: true })
  }, [buttonRef, enabled, open])

  useEffect(() => {
    if (!enabled || !open) return
    let outside = false
    const start = ({ target }: Event) => {
      outside = !rootRef.current?.contains(target as Node)
    }
    // Not where it is cancelled, by a finger that scrolls the page
    const end = () => {
      if (outside) closeRef.current()
    }
    document.addEventListener('pointerdown', start, true)
    document.addEventListener('pointerup', end, true)
    return () => {
      document.removeEventListener('pointerdown', start, true)
      document.removeEventListener('pointerup', end, true)
    }
  }, [enabled, open, rootRef])

  return {
    inputRef,
    onPointerDown: ({ pointerType }: PointerEvent) => {
      byFingerRef.current = pointerType !== 'mouse'
    },
    onKeyDown: () => {
      byFingerRef.current = false
    },
    /** Whether the focus goes on elsewhere, and not from one of the two to the other */
    leaves: ({ relatedTarget }: FocusEvent): boolean => {
      if (!enabled) return true
      if (rootRef.current?.contains(relatedTarget)) return false
      // A phone takes it as well where its keyboard is put away to see more of the list
      if (open && !relatedTarget && byFingerRef.current) return false
      goesRef.current = !!relatedTarget
      return true
    },
  }
}
