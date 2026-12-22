/** Whether the user asked for less motion; not where there is no way to tell */
export function prefersReducedMotion(): boolean {
  return Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
}
