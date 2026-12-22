/** Milliseconds a region has to be there before what is written in it is read */
const NOTICE = 100

/**
 * Has assistive technology read a text, which what a button has inside is not. A dialog that is
 * open keeps it from all that is outside, so it goes in the one the element is in.
 */
export function announce(element: Element, text: string): () => void {
  const region = document.createElement('div')
  region.setAttribute('role', 'status')
  region.style.cssText =
    'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
  const host = element.closest('dialog') ?? document.body
  host.append(region)
  const timer = setTimeout(() => {
    region.textContent = text
  }, NOTICE)
  return () => {
    clearTimeout(timer)
    region.remove()
  }
}
