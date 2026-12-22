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
    const wanted = Math.min(element.scrollHeight, maxHeight)
    const measure = () => {
      const field = anchor.getBoundingClientRect()
      const area = visibleArea(element)
      const roomIn = ({ top, bottom }: { top: number; bottom: number }) => ({
        above: field.top - top - gap - MARGIN,
        below: bottom - field.bottom - gap - MARGIN,
      })
      let room = roomIn(area)
      // Where a card or a scrolling area would cut it off, it goes above everything
      const cut = Math.max(room.above, room.below) < wanted
      if (cut) {
        if (field.bottom < area.top || field.top > area.bottom) {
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
      const past =
        field.left +
        element.offsetWidth +
        MARGIN -
        document.documentElement.clientWidth
      setPlace({
        up,
        room: Math.max(up ? room.above : room.below, 0),
        shift: Math.max(Math.min(past, field.left - MARGIN), 0),
        field: cut ? field : undefined,
      })
    }
    const follow = (event: Event) => {
      if (element.popover && event.target !== element) measure()
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', follow, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', follow, true)
    }
  }, [fieldRef, gap, maxHeight, open, popupRef])

  return place
}
