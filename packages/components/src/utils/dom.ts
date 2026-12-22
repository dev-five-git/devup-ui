import {
  Children,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
  version,
} from 'react'

/** One ref callback giving the node to every ref it is given, in React 18 and 19 alike; none when there is no ref to give it to */
export function mergeRefs<T>(
  ...refs: (Ref<T> | undefined)[]
): RefCallback<T> | undefined {
  const given = refs.filter((ref) => ref != null)
  if (given.length === 0) return undefined
  return (node) => {
    for (const ref of given) {
      if (typeof ref === 'function') ref(node)
      else ref.current = node
    }
  }
}

/** Empties an input with a real input event, so the change reaches React and the owner as it does when the user types */
export function clearInput(input: HTMLInputElement): void {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set?.call(input, '')
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

/** A space separated token list of the ids given, without the missing ones */
export function joinIds(
  ...ids: (string | false | null | undefined)[]
): string | undefined {
  const joined = ids.filter(Boolean).join(' ')
  return joined || undefined
}

/**
 * The one child a component reads the type and the props of, once it is there. A server component
 * hands over an element whose code is still loading as a lazy one, which has neither.
 */
export function loadedChild<T extends ReactNode>(child: T): T {
  // The one public way to a lazy child: it suspends until the child is loaded
  // eslint-disable-next-line @eslint-react/no-children-to-array
  const loaded = Children.toArray(child)
  return loaded.length === 1 ? (loaded[0] as T) : child
}

/** The ref of an element, which React 19 keeps in its props and React 18 beside them */
export function elementRef(
  element: ReactElement,
  major = Number.parseInt(version, 10),
): Ref<HTMLElement> {
  const holder = major >= 19 ? element.props : element
  return (holder as { ref?: Ref<HTMLElement> }).ref ?? null
}
