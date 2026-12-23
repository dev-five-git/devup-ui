import { type RefObject, useRef, useState } from 'react'

import { visibleArea } from '../components/Tooltip/place'
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect'

/** The least room between a popup and the edge of the area it shows in */
const MARGIN = 8

export interface PopupPlace {
  /** Whether the popup opens up */
  up: boolean
  /** Pixels it may be tall */
  room: number
  /** Pixels it moves to the left to stay on the screen */
  shift: number
  /** The field on the screen, for a popup above everything rather than in the page */
  field?: DOMRect
}

interface PopupPlaceOptions {
  open: boolean
  fieldRef: RefObject<HTMLElement | null>
  popupRef: RefObject<HTMLElement | null>
  /** Pixels between the field and the popup */
  gap: number
  /** The tallest the popup gets */
  maxHeight: number
  /** Whether it ends where the field does, rather than starts there */
  atEnd?: boolean
  /** Called when the field is scrolled out of the area it shows in */
  onLost: () => void
}

/** Where a popup of a field goes: up where there is more room than below, and no taller than the room there is */
export function usePopupPlace({
  open,
  fieldRef,
  popupRef,
  gap,
  maxHeight,
  atEnd = false,
  onLost,
}: PopupPlaceOptions): PopupPlace {
  const [place, setPlace] = useState<PopupPlace>({
    up: false,
    room: maxHeight,
    shift: 0,
  })
  const onLostRef = useRef(onLost)
  useBrowserLayoutEffect(() => {
    onLostRef.current = onLost
  })

  useBrowserLayoutEffect(() => {
    const anchor = fieldRef.current
    const element = popupRef.current
    if (!open || !anchor || !element) return
    const measure = () => {
      const wanted = Math.min(element.scrollHeight, maxHeight)
      const field = anchor.getBoundingClientRect()
      const area = visibleArea(element)
      const roomIn = ({ top, bottom }: { top: number; bottom: number }) => ({
        above: field.top - top - gap - MARGIN,
        below: bottom - field.bottom - gap - MARGIN,
      })
      let room = roomIn(area)
      const width = element.offsetWidth
      const past =
        field.left + width + MARGIN - document.documentElement.clientWidth
      const shift = atEnd ? 0 : Math.max(Math.min(past, field.left - MARGIN), 0)
      const left = atEnd ? field.right - width : field.left - shift
      // Where a card or a scrolling area would cut it off, it goes above everything.
      // Widths are rounded, and one as wide as the area is not past it
      const cut =
        // Above everything already, where it has no place in the page to go back to
        !!element.popover ||
        Math.max(room.above, room.below) < wanted ||
        left < area.left - 1 ||
        left + width > area.right + 1
      if (cut) {
        if (
          field.bottom < area.top ||
          field.top > area.bottom ||
          field.right < area.left ||
          field.left > area.right
        ) {
          onLostRef.current()
          return
        }
        room = roomIn({
          top: 0,
          bottom: document.documentElement.clientHeight,
        })
        element.popover = 'manual'
        if (!element.matches(':popover-open')) element.showPopover?.()
      }
      const up = room.below < wanted && room.above > room.below
      setPlace({
        up,
        room: Math.max(up ? room.above : room.below, 0),
        shift,
        field: cut ? field : undefined,
      })
    }
    const follow = (event: Event) => {
      if (element.popover && event.target !== element) measure()
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', follow, true)
    // Either may get another width after the window did, as a calendar of two months does
    const observer = window.ResizeObserver && new ResizeObserver(measure)
    observer?.observe(anchor)
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', follow, true)
    }
  }, [atEnd, fieldRef, gap, maxHeight, open, popupRef])

  return place
}
