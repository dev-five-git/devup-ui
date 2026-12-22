import { type PointerEvent, type RefObject, useRef } from 'react'

import { prefersReducedMotion } from '../../utils/prefersReducedMotion'

/** Pixels a press may move and still be a press */
const PRESS = 4
/** Pixels per millisecond that make a flick */
const FLICK = 0.5
/** Milliseconds a flick is measured over */
const RECENT = 80

interface Drag {
  pointer: number
  from: number
  moves: { at: number; y: number }[]
  moved: boolean
}

/**
 * Lets a sheet be dragged down by a part of it. Let go after a third of its height, or with a flick
 * down, it asks to close; before that, or with a flick up, it goes back.
 */
export function useDragToClose(
  sheetRef: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const dragRef = useRef<Drag>(undefined)
  const draggedRef = useRef(false)

  const place = (distance: number) =>
    sheetRef.current?.style.setProperty('--sheetDrag', `${distance}px`)

  const settle = (distance: number) => {
    place(0)
    if (prefersReducedMotion()) return
    sheetRef.current?.animate?.(
      { transform: [`translateY(${distance}px)`, 'none'] },
      { duration: 200, easing: 'ease-out' },
    )
  }

  const end = (event: PointerEvent, cancelled: boolean) => {
    const drag = dragRef.current
    if (drag?.pointer !== event.pointerId) return
    dragRef.current = undefined
    draggedRef.current = drag.moved
    if (!drag.moved) return

    const sheet = sheetRef.current
    const distance = Math.max(event.clientY - drag.from, 0)
    const now = Date.now()
    const recent = drag.moves.filter((move) => now - move.at <= RECENT)
    const lowest = Math.max(...recent.map((move) => move.y))
    // On its way back up, only the way up counts
    const start =
      lowest - event.clientY > PRESS
        ? recent.findLast((move) => move.y === lowest)
        : recent[0]
    const speed = start
      ? (event.clientY - start.y) / Math.max(now - start.at, 1)
      : 0
    const far = distance > (sheet?.offsetHeight ?? 0) / 3
    const closes = speed > FLICK ? distance > PRESS : far && speed >= -FLICK
    if (cancelled || !closes) {
      settle(distance)
      return
    }
    onClose()
    // Its owner may keep it open
    setTimeout(() => {
      if (sheet?.isConnected && !sheet.dataset.leaving) settle(distance)
    })
  }

  return {
    /** Whether the press that just ended moved the sheet, and is no press on what is under it */
    dragged: () => draggedRef.current,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        draggedRef.current = false
        if (event.button !== 0 || dragRef.current) return
        dragRef.current = {
          pointer: event.pointerId,
          from: event.clientY,
          moves: [{ at: Date.now(), y: event.clientY }],
          moved: false,
        }
      },
      onPointerMove: (event: PointerEvent) => {
        const drag = dragRef.current
        if (drag?.pointer !== event.pointerId) return
        const distance = event.clientY - drag.from
        if (!drag.moved && Math.abs(distance) < PRESS) return
        if (!drag.moved) {
          drag.moved = true
          event.currentTarget.setPointerCapture?.(event.pointerId)
        }
        const now = Date.now()
        drag.moves = [
          ...drag.moves.filter((move) => now - move.at <= RECENT),
          { at: now, y: event.clientY },
        ]
        place(Math.max(distance, 0))
      },
      onPointerUp: (event: PointerEvent) => end(event, false),
      onPointerCancel: (event: PointerEvent) => end(event, true),
    },
  }
}
