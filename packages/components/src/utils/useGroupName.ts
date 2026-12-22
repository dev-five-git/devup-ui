import { type RefObject, useEffect } from 'react'

/** Names a group of fields by the `Label` of its first one, which would name that one alone */
export function useGroupName(
  groupRef: RefObject<HTMLElement | null>,
  fieldId: string,
  ariaLabel: string | undefined,
  labelledBy: string | undefined,
): void {
  useEffect(() => {
    const group = groupRef.current
    const text = document.querySelector(
      `label[for="${CSS.escape(fieldId)}"]`,
    )?.textContent
    if (!group || !text || ariaLabel || labelledBy) return
    group.setAttribute('aria-label', text)
    return () => group.removeAttribute('aria-label')
  }, [ariaLabel, fieldId, groupRef, labelledBy])
}
