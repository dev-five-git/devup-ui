import { type RefObject, useRef, useState } from 'react'

import { visibleArea } from '../components/Tooltip/place'
import { useBrowserLayoutEffect } from './useBrowserLayoutEffect'

/** The least room between a popup and the edge of the area it shows in */
const MARGIN = 8
/** The least room that keeps a popup on its side, with a field and a list that is cut off in it */
const LEAST = 120

export interface PopupPlace {
  /** Whether the popup opens up */
  up: boolean
  /** Pixels it may be tall */
  room: number
  /** Pixels it is tall with all that was in it as it opened */
  height: number
  /** Pixels it moves to the left to stay on the screen */
  shift: number
  /** Pixels it moves up over the keyboard of a phone, which may cover its field */
  lift: number
  /** The field on the screen, for a popup above everything rather than in the page */
  field?: DOMRect
}

interface PopupPlaceOptions {
  open: boolean
  fieldRef: RefObject<HTMLElement | null>
  popupRef: RefObject<HTMLElement | null>
  /**
   * What scrolls in the popup, below a field to type in. What is typed makes it shorter, for which
   * the popup does not go to the other side, and the keyboard of a phone leaves less room for it
   */
  scrollerRef?: RefObject<HTMLElement | null>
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
  scrollerRef,
  gap,
  maxHeight,
  atEnd = false,
  onLost,
}: PopupPlaceOptions): PopupPlace {
  const [place, setPlace] = useState<PopupPlace>({
    up: false,
    room: maxHeight,
    height: maxHeight,
    shift: 0,
    lift: 0,
  })
  const onLostRef = useRef(onLost)
  useBrowserLayoutEffect(() => {
    onLostRef.current = onLost
  })

  useBrowserLayoutEffect(() => {
    const anchor = fieldRef.current
    const element = popupRef.current
    if (!open || !anchor || !element) return
    const scroller = scrollerRef?.current
    const viewport = scroller ? window.visualViewport : undefined
    const full =
      scroller &&
      element.offsetHeight - scroller.clientHeight + scroller.scrollHeight
    let up: boolean | undefined
    const measure = () => {
      const wanted = Math.min(full ?? element.scrollHeight, maxHeight)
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
      let lift = 0
      // Where the top of the screen is to what is `fixed`, which iOS leaves behind as it scrolls the page
      let origin = 0
      // Smaller as well where the page is zoomed in on
      if (viewport && viewport.scale <= 1) {
        // Of the page and not of the screen: iOS scrolls that under its keyboard, and tells of it twice
        const top = viewport.pageTop - window.scrollY
        const bottom = top + viewport.height
        origin = viewport.offsetTop - top
        const seen = roomIn({ top, bottom })
        lift = Math.max(field.top - gap - (bottom - MARGIN), 0)
        room = {
          above: Math.min(room.above, seen.above) - lift,
          below: Math.min(room.below, seen.below),
        }
      }
      const stays =
        scroller &&
        up !== undefined &&
        (up ? room.above : room.below) >= Math.min(wanted, LEAST)
      if (!stays) up = room.below < wanted && room.above > room.below
      setPlace({
        up: !!up,
        room: Math.max(up ? room.above : room.below, 0),
        height: wanted,
        shift,
        lift: up ? lift : 0,
        field: cut
          ? new DOMRect(field.x, field.y + origin, field.width, field.height)
          : undefined,
      })
    }
    const follow = (event: Event) => {
      if (element.popover && event.target !== element) measure()
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', follow, true)
    viewport?.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', measure)
    // Either may get another width after the window did, as a calendar of two months does
    const observer = window.ResizeObserver && new ResizeObserver(measure)
    observer?.observe(anchor)
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', follow, true)
      viewport?.removeEventListener('resize', measure)
      viewport?.removeEventListener('scroll', measure)
    }
  }, [atEnd, fieldRef, gap, maxHeight, open, popupRef, scrollerRef])

  return place
}
