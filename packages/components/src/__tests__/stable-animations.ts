/** A copy of an element without keyframes names in its classes: they count up in the order modules compile, so a snapshot of them depends on the tests that ran before */
export function stableAnimations(element: HTMLElement): HTMLElement {
  const copy = element.cloneNode(true) as HTMLElement
  for (const node of copy.querySelectorAll('[class*="animation-"]')) {
    node.setAttribute(
      'class',
      node.className
        .toString()
        .replace(/(animation(?:-name)?-0-)[a-z]+(?=_s_|--|-_at_)/g, '$1name'),
    )
  }
  return copy
}
