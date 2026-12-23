import { css } from '@devup-ui/react'
import { type RefCallback, useCallback, useRef } from 'react'

/** The scrollbar of what scrolls down, for a mouse: 4px wide, round and without a track. A finger has the one of its browser */
export const slimScrollbar = css({
  _media: {
    '(hover: hover) and (pointer: fine)': {
      selectors: {
        '&::-webkit-scrollbar': { w: '4px' },
        '&::-webkit-scrollbar-thumb': {
          bg: 'var(--borderBold, light-dark(#93939B, #75757F))',
          borderRadius: '2px',
          // Else it has the color of what is under it in high contrast
          forcedColorAdjust: 'none',
        },
        '&::-webkit-scrollbar-track': { bg: 'transparent' },
      },
    },
  },
  // Where a scrollbar has no parts to draw
  _supports: {
    'not selector(::-webkit-scrollbar)': {
      scrollbarColor:
        'var(--borderBold, light-dark(#93939B, #75757F)) transparent',
      scrollbarWidth: 'thin',
    },
  },
})

/** As `slimScrollbar`, in the 4px around the items of a popup, of which the line around it is one */
export const popupScrollbar = css({
  _media: {
    '(hover: hover) and (pointer: fine)': {
      selectors: {
        '&::-webkit-scrollbar': { w: '3px' },
        '&::-webkit-scrollbar-thumb': {
          bg: 'var(--borderBold, light-dark(#93939B, #75757F))',
          borderRadius: '2px',
          forcedColorAdjust: 'none',
        },
        // Between the round corners
        '&::-webkit-scrollbar-track': { bg: 'transparent', my: '12px' },
      },
    },
  },
  _supports: {
    'not selector(::-webkit-scrollbar)': {
      scrollbarColor:
        'var(--borderBold, light-dark(#93939B, #75757F)) transparent',
      scrollbarWidth: 'thin',
    },
  },
})

/** Tells CSS how many pixels of room the scrollbar of an element takes, which are none where it lies over what scrolls */
function measure(element: HTMLElement) {
  const { borderLeftWidth, borderRightWidth } = getComputedStyle(element)
  const width =
    element.offsetWidth -
    element.clientWidth -
    (Number.parseFloat(borderLeftWidth) || 0) -
    (Number.parseFloat(borderRightWidth) || 0)
  if (width > 0) element.style.setProperty('--scrollbar', `${width}`)
  else element.style.removeProperty('--scrollbar')
}

/**
 * A ref for what scrolls down, which has `--scrollbar` for the padding at its end: less of it by so
 * many pixels keeps what is in it as wide as it is without a scrollbar.
 */
export function useScrollbar(): RefCallback<HTMLElement> {
  const observerRef = useRef<ResizeObserver>(undefined)
  return useCallback((element) => {
    observerRef.current?.disconnect()
    observerRef.current = undefined
    if (!element) return
    measure(element)
    if (typeof ResizeObserver === 'undefined') return
    // A scrollbar that comes or goes changes the room in it
    observerRef.current = new ResizeObserver(() => measure(element))
    observerRef.current.observe(element)
  }, [])
}
