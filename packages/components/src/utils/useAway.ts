import { type FocusEvent, type RefObject, useEffect, useRef } from 'react'

import { useBrowserLayoutEffect } from './useBrowserLayoutEffect'

/**
 * Tells when someone is done with a field and goes on elsewhere: as focus leaves it, or once a press elsewhere is over. What
 * it says then may move the page, which is not to happen under a press.
 */
export function useAway(
  rootRef: RefObject<HTMLElement | null>,
  onAway: () => void,
): {
  /** Of what is around the field. Whether focus leaves it, and not for a press in it: Safari gives none to buttons */
  isAway: (event: FocusEvent) => boolean
} {
  const pressRef = useRef<'in' | 'out'>(undefined)
  const onAwayRef = useRef(onAway)
  useBrowserLayoutEffect(() => {
    onAwayRef.current = onAway
  })

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const start = ({ target }: Event) => {
      pressRef.current = rootRef.current?.contains(target as Node)
        ? 'in'
        : 'out'
    }
    const end = () => {
      // After its click
      if (pressRef.current === 'out') {
        timer = setTimeout(() => onAwayRef.current())
      }
      pressRef.current = undefined
    }
    document.addEventListener('pointerdown', start, true)
    document.addEventListener('pointerup', end, true)
    document.addEventListener('pointercancel', end, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', start, true)
      document.removeEventListener('pointerup', end, true)
      document.removeEventListener('pointercancel', end, true)
    }
  }, [rootRef])

  return {
    isAway: ({ currentTarget, relatedTarget }) => {
      const away =
        pressRef.current !== 'in' && !currentTarget.contains(relatedTarget)
      if (away && !pressRef.current) onAwayRef.current()
      return away
    },
  }
}
