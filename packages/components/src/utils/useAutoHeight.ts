import { type RefObject } from 'react'

import { useBrowserLayoutEffect } from './useBrowserLayoutEffect'

/**
 * Keeps a textarea as tall as its text where the browser does not do so by `field-sizing`. How
 * tall it is at least and at most is left to its styles.
 */
export function useAutoHeight(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: unknown,
  enabled: boolean,
) {
  useBrowserLayoutEffect(() => {
    const element = ref.current
    if (!element || !enabled) return
    if (globalThis.CSS?.supports?.('field-sizing', 'content')) return
    let width = -1
    const fit = () => {
      width = element.offsetWidth
      element.style.height = 'auto'
      const lines = element.offsetHeight - element.clientHeight
      element.style.height = `${element.scrollHeight + lines}px`
    }
    fit()
    element.addEventListener('input', fit)
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            // Its own height is no reason to measure again
            if (element.offsetWidth !== width) fit()
          })
    observer?.observe(element)
    return () => {
      element.removeEventListener('input', fit)
      observer?.disconnect()
    }
  }, [enabled, ref, value])
}
