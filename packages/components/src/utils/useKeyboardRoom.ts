import { type RefObject, useEffect } from 'react'

/**
 * Tells an element how many pixels of the screen are out of sight while a keyboard is there: those
 * under it as `--keyboard`, and those the page is moved up by as `--keyboardTop`. Phones draw it over
 * the page, and over what is `fixed` there. What is typed in is scrolled to
 */
export function useKeyboardRoom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const measure = () => {
      const { height, offsetTop, scale } = viewport
      const covered = document.documentElement.clientHeight - height
      // It is smaller as well where the page is zoomed in on
      const has = scale <= 1 && covered > 0
      const under = has ? Math.max(Math.round(covered - offsetTop), 0) : 0
      const over = has ? Math.max(Math.round(offsetTop), 0) : 0
      const { style } = ref.current!
      style.setProperty('--keyboard', String(under))
      style.setProperty('--keyboardTop', String(over))
      return has
    }
    const onResize = () => {
      if (measure() && ref.current!.contains(document.activeElement)) {
        document.activeElement!.scrollIntoView({ block: 'center' })
      }
    }
    viewport.addEventListener('resize', onResize)
    // iOS moves the page as the focus goes from one field to another
    viewport.addEventListener('scroll', measure)
    return () => {
      viewport.removeEventListener('resize', onResize)
      viewport.removeEventListener('scroll', measure)
    }
  }, [ref])
}
