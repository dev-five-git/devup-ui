import { type RefObject, useEffect } from 'react'

/**
 * Tells an element how many pixels at the bottom of the screen a keyboard covers, as `--keyboard`.
 * Phones draw it over the page, and over what is `fixed` there. What is typed in is scrolled to
 */
export function useKeyboardRoom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const measure = () => {
      const element = ref.current!
      // It is smaller as well where the page is zoomed in on
      const covered =
        viewport.scale > 1
          ? 0
          : document.documentElement.clientHeight -
            viewport.height -
            viewport.offsetTop
      element.style.setProperty(
        '--keyboard',
        String(Math.max(Math.round(covered), 0)),
      )
      if (covered > 0 && element.contains(document.activeElement)) {
        document.activeElement!.scrollIntoView({ block: 'center' })
      }
    }
    viewport.addEventListener('resize', measure)
    return () => viewport.removeEventListener('resize', measure)
  }, [ref])
}
