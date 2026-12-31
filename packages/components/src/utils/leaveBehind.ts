import { prefersReducedMotion } from './prefersReducedMotion'

/** How a dialog goes when it is closed */
export interface LeaveMotion {
  /** In milliseconds */
  duration: number
  from: Keyframe
  to: Keyframe
}

/** Milliseconds a dialog takes to fade where motion is reduced */
export const REDUCED_LEAVE = 100

/** Milliseconds a frame takes, by which timers and clocks may differ */
const FRAME = 16

/** Where the animations in an element are, by their names */
const timesOf = (element: Element) =>
  new Map(
    element
      .getAnimations?.()
      .map((animation) => [nameOf(animation), animation.currentTime]),
  )

const nameOf = (animation: Animation) =>
  (animation as CSSAnimation).animationName

/**
 * Lets a dialog go with its motion where it is taken away without being closed, as when picking
 * something in it opens another page. What it looks like stays over the new page until it is gone,
 * and cannot be pressed or read. Called before the dialog is taken away; `leftFor` is how long it
 * has been on its way out by then, if it is.
 */
export function leaveBehind(
  dialog: HTMLDialogElement,
  { duration, from, to }: LeaveMotion,
  leftFor?: number,
): void {
  const reduced = prefersReducedMotion()
  const takes = reduced ? REDUCED_LEAVE : duration
  const past = leftFor ?? 0
  // There is nothing to see where it is all but gone, or was never laid out
  if (past > takes - FRAME || !dialog.offsetHeight) return

  const now = getComputedStyle(dialog)
  const behind = getComputedStyle(dialog, '::backdrop')
  // From how far it had come when it was still opening
  const start =
    leftFor === undefined
      ? { opacity: now.opacity, transform: now.transform }
      : from
  const picture = dialog.cloneNode(true) as HTMLDialogElement
  const backdrop = document.createElement('div')
  const parts = [...dialog.querySelectorAll('*')].map((element) => ({
    scrollTop: element.scrollTop,
    times: timesOf(element),
  }))
  const color = behind.backgroundColor
  const shade = leftFor === undefined ? behind.opacity : 1

  queueMicrotask(() => {
    // Strict mode runs effects twice, and the dialog stays
    if (dialog.isConnected) return

    picture.removeAttribute('open')
    Object.assign(picture.style, { animation: 'none', pointerEvents: 'none' })
    Object.assign(backdrop.style, {
      background: color,
      inset: '0',
      pointerEvents: 'none',
      position: 'fixed',
    })
    const options: KeyframeAnimationOptions = {
      duration: takes,
      easing: reduced ? 'linear' : 'ease-in',
      fill: 'forwards',
    }
    const play = (element: HTMLElement, keyframes: Keyframe[]) => {
      element.inert = true
      element.setAttribute('aria-hidden', 'true')
      element.style.zIndex = '2147483647'
      document.body.append(element)
      const animation = element.animate(keyframes, options)
      animation.currentTime = past
      animation.onfinish = () => element.remove()
    }

    play(backdrop, [{ opacity: shade }, { opacity: 0 }])
    play(
      picture,
      reduced ? [{ opacity: start.opacity ?? 1 }, { opacity: 0 }] : [start, to],
    )
    picture.querySelectorAll('*').forEach((element, index) => {
      const part = parts[index]
      if (part?.scrollTop) element.scrollTop = part.scrollTop
      // A copy would play what is in it from the start, so that it comes in again on its way out
      for (const animation of element.getAnimations?.() ?? []) {
        const time = part?.times.get(nameOf(animation))
        if (time == null) animation.finish()
        else animation.currentTime = time
      }
    })
  })
}
