/** Where the color of the examples is kept */
export const EXAMPLE_COLOR_STORAGE_KEY = 'devup-ui-example-color'

/** What the examples take their colors from, on the root of the page */
export const EXAMPLE_COLOR_VARS = [
  '--exampleActive',
  '--exampleBg',
  '--exampleHover',
  '--exampleLine',
  '--exampleOn',
  '--examplePrimary',
  '--exampleRange',
  '--exampleText',
] as const

/**
 * Gives the examples the color that was chosen before, or in another tab.
 *
 * The root layout inlines this function (through `toString()`, so it must stay
 * self-contained) in `<head>`, so that no page paints in the first color.
 *
 * @param storageKey `EXAMPLE_COLOR_STORAGE_KEY`
 * @param names `EXAMPLE_COLOR_VARS`
 */
export function restoreExampleColor(
  storageKey: string,
  names: readonly string[],
): void {
  const root = document.documentElement
  const restore = () => {
    let vars: Record<string, unknown> = {}
    try {
      vars = JSON.parse(localStorage.getItem(storageKey) || '{}').vars || {}
    } catch {
      // Blocked, or not what this site wrote
    }
    let some = false
    for (const name of names) {
      const value = vars[name]
      if (typeof value === 'string') {
        root.style.setProperty(name, value)
        some = true
      } else root.style.removeProperty(name)
    }
    root.toggleAttribute('data-example-color', some)
  }
  restore()
  addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) restore()
  })
}
